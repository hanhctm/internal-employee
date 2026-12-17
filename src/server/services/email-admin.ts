import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { assertRole, BusinessError, NotFoundError, type Actor } from '@/server/actor'
import { EMAIL_TEMPLATES, TEMPLATE_BY_CODE, type TemplateCode } from '@/server/email/catalog'
import { renderEmail, isTemplateCode } from '@/server/email/render'
import { dispatchEmail, enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'

export async function listTemplates(actor: Actor) {
  assertRole(actor, 'ADMIN')
  const rows = await db.emailTemplate.findMany()
  const byCode = new Map(rows.map((r) => [r.code, r]))
  return EMAIL_TEMPLATES.map((t) => ({
    code: t.code,
    name: t.name,
    variables: t.variables,
    subject: byCode.get(t.code)?.subject ?? t.subject,
    intro: byCode.get(t.code)?.intro ?? t.intro,
    defaultSubject: t.subject,
    defaultIntro: t.intro,
    updatedAt: byCode.get(t.code)?.updatedAt ?? null,
  }))
}

function checkVars(code: TemplateCode, text: string) {
  const allowed = new Set(TEMPLATE_BY_CODE.get(code)!.variables)
  const used = [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]!)
  const bad = used.filter((v) => !allowed.has(v))
  if (bad.length) throw new BusinessError(`Biến không có trong mẫu này: ${bad.map((b) => `{{${b}}}`).join(', ')}.`)
}

export async function updateTemplate(actor: Actor, input: { code: string; subject: string; intro: string }) {
  assertRole(actor, 'ADMIN')
  if (!isTemplateCode(input.code)) throw new NotFoundError()
  checkVars(input.code, input.subject)
  checkVars(input.code, input.intro)
  const before = await db.emailTemplate.findUnique({ where: { code: input.code } })
  await db.emailTemplate.upsert({
    where: { code: input.code },
    update: { subject: input.subject, intro: input.intro, updatedBy: actor.userId },
    create: { code: input.code, subject: input.subject, intro: input.intro, updatedBy: actor.userId },
  })
  await audit(actor, 'email_template.update', { type: 'email_template', id: input.code }, { before: before ? { subject: before.subject, intro: before.intro } : null, after: { subject: input.subject, intro: input.intro } })
}

export async function previewTemplate(actor: Actor, input: { code: string; subject: string; intro: string }) {
  assertRole(actor, 'ADMIN')
  if (!isTemplateCode(input.code)) throw new NotFoundError()
  const t = TEMPLATE_BY_CODE.get(input.code)!
  return renderEmail(input.code, { subject: input.subject, intro: input.intro }, { ...t.sample, link: appUrl('/dashboard') })
}

export async function sendTestEmail(actor: Actor, code: string) {
  assertRole(actor, 'ADMIN')
  if (!isTemplateCode(code)) throw new NotFoundError()
  const t = TEMPLATE_BY_CODE.get(code)!
  await enqueueEmail({ template: code, to: actor.email, data: { ...t.sample, ho_ten: actor.name, link: appUrl('/dashboard') }, dedupeKey: `test:${code}:${actor.userId}:${Date.now()}` })
}

export async function listOutbox(actor: Actor, f: { status?: string; template?: string; q?: string; page: number; pageSize?: number }) {
  assertRole(actor, 'ADMIN')
  const pageSize = f.pageSize ?? 25
  const where = {
    ...(f.status && ['PENDING', 'SENT', 'FAILED'].includes(f.status) ? { status: f.status as 'PENDING' | 'SENT' | 'FAILED' } : {}),
    ...(f.template ? { templateCode: f.template } : {}),
    ...(f.q ? { toAddresses: { has: f.q.trim().toLowerCase() } } : {}),
  }
  const [total, rows, counts] = await Promise.all([
    db.emailOutbox.count({ where }),
    db.emailOutbox.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (f.page - 1) * pageSize, take: pageSize, select: { id: true, templateCode: true, toAddresses: true, status: true, attempts: true, lastError: true, sentAt: true, createdAt: true } }),
    db.emailOutbox.groupBy({ by: ['status'], _count: true }),
  ])
  return { total, rows, page: f.page, pageSize, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) as Record<string, number> }
}

/** Gửi lại mail FAILED (hoặc PENDING bị kẹt). */
export async function retryEmail(actor: Actor, id: string) {
  assertRole(actor, 'ADMIN')
  const row = await db.emailOutbox.findUnique({ where: { id } })
  if (!row) throw new NotFoundError()
  if (row.status === 'SENT') throw new BusinessError('Mail đã gửi thành công.')
  await db.emailOutbox.update({ where: { id }, data: { status: 'PENDING', attempts: 0, lastError: null } })
  await audit(actor, 'email.retry', { type: 'email_outbox', id })
  await dispatchEmail(id)
}
