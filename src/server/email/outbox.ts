import { db } from '@/server/db'
import type { TemplateCode } from './catalog'
import { renderEmail } from './render'
import { emailFrom, getTransport } from './transport'

export const MAX_EMAIL_ATTEMPTS = 3

export type EnqueueEmailInput = {
  template: TemplateCode
  to: string | string[]
  cc?: string[]
  data: Record<string, unknown>
  /** Khóa chống gửi trùng, vd. late-request:{id}. Ghi trùng bị bỏ qua. */
  dedupeKey: string
  /** Mail chỉ mang tính thông tin: bỏ qua người đã tắt (users.email_opt_out). */
  optional?: boolean
}

type Dispatcher = (outboxId: string) => Promise<void>
let dispatcher: Dispatcher | null = null

/** Web/worker đăng ký cách đẩy job send-email (pg-boss). Chưa đăng ký → gửi ngay trong tiến trình hiện tại. */
export function setEmailDispatcher(fn: Dispatcher) {
  dispatcher = fn
}

/**
 * Ghi một dòng email_outbox (dedupe theo dedupeKey) rồi đẩy job gửi.
 * Trả id dòng mới, hoặc null nếu đã có mail cùng dedupeKey / không còn người nhận.
 */
export async function enqueueEmail(input: EnqueueEmailInput): Promise<string | null> {
  let to = (Array.isArray(input.to) ? input.to : [input.to]).map((e) => e.trim().toLowerCase()).filter(Boolean)
  if (input.optional && to.length) {
    const optedOut = await db.user.findMany({ where: { email: { in: to }, emailOptOut: true }, select: { email: true } })
    const skip = new Set(optedOut.map((u) => u.email))
    to = to.filter((e) => !skip.has(e))
  }
  if (!to.length) return null
  const rows = await db.$queryRaw<{ id: string }[]>`
    INSERT INTO email_outbox (dedupe_key, template_code, to_addresses, cc_addresses, data)
    VALUES (${input.dedupeKey}, ${input.template}, ${to}::text[], ${input.cc ?? []}::text[], ${JSON.stringify(input.data)}::jsonb)
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id`
  const id = rows[0]?.id ?? null
  if (id) await dispatch(id)
  return id
}

async function dispatch(id: string) {
  if (dispatcher) {
    await dispatcher(id)
    return
  }
  // Không có hàng đợi (script, test): gửi ngay, lỗi không làm hỏng nghiệp vụ.
  await sendOutboxEmail(id).catch(() => undefined)
}

/** Gửi một dòng outbox. Ném lỗi khi SMTP lỗi để pg-boss retry; sau MAX_EMAIL_ATTEMPTS lần → FAILED. */
export async function sendOutboxEmail(id: string): Promise<'SENT' | 'SKIPPED'> {
  const row = await db.emailOutbox.findUnique({ where: { id }, include: { template: true } })
  if (!row || row.status === 'SENT') return 'SKIPPED'
  const { subject, html, text } = await renderEmail(
    row.templateCode as TemplateCode,
    { subject: row.template.subject, intro: row.template.intro },
    (row.data ?? {}) as Record<string, unknown>,
  )
  try {
    await getTransport().sendMail({ from: emailFrom(), to: row.toAddresses, cc: row.ccAddresses, subject, html, text })
    await db.emailOutbox.update({ where: { id }, data: { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, lastError: null } })
    return 'SENT'
  } catch (e) {
    const attempts = row.attempts + 1
    await db.emailOutbox.update({
      where: { id },
      data: { attempts, lastError: e instanceof Error ? e.message.slice(0, 500) : String(e), status: attempts >= MAX_EMAIL_ATTEMPTS ? 'FAILED' : 'PENDING' },
    })
    throw e
  }
}
