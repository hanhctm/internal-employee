import { cache } from 'react'
import { db } from '@/server/db'
import { ruleSetSchema, type RuleSet } from '@/server/rules/rule-set'
import { dateKeyOfDbDate, dbDate, todayKey, type DateKey } from '@/lib/time'
import { assertRole, BusinessError, type Actor } from '@/server/actor'
import { audit } from '@/server/audit'

/** Bản quy tắc có effective_from lớn nhất ≤ date (Backend Schema 6.3). */
export async function getRulesAt(date: DateKey = todayKey()): Promise<RuleSet> {
  const row = await db.ruleSet.findFirst({
    where: { effectiveFrom: { lte: dbDate(date) } },
    orderBy: { effectiveFrom: 'desc' },
  })
  if (!row) throw new Error('Chưa có cấu hình quy tắc (rule_sets). Hãy chạy npm run db:seed.')
  return ruleSetSchema.parse(row.config)
}

/** Cache trong phạm vi 1 request React. */
export const getRules = cache(getRulesAt)

// ───────────── Quản trị quy tắc (/admin/rules) ─────────────

/** Các trường cấp 1 khác nhau giữa 2 bản (để hiện “đã đổi gì” trong lịch sử phiên bản). */
export function changedKeys(a: Record<string, unknown> | null, b: Record<string, unknown>): string[] {
  if (!a) return []
  return Object.keys(b).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
}

export async function listRuleSets(actor: Actor) {
  assertRole(actor, 'ADMIN')
  const rows = await db.ruleSet.findMany({ orderBy: { effectiveFrom: 'asc' } })
  const users = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdBy))] } }, select: { id: true, name: true } })
  const names = new Map(users.map((u) => [u.id, u.name]))
  const today = todayKey()
  let current: string | null = null
  for (const r of rows) if (dateKeyOfDbDate(r.effectiveFrom) <= today) current = r.id
  return rows
    .map((r, i) => {
      const from = dateKeyOfDbDate(r.effectiveFrom)
      return {
        id: r.id,
        effectiveFrom: from,
        createdAt: r.createdAt,
        createdBy: names.get(r.createdBy) ?? r.createdBy,
        config: ruleSetSchema.parse(r.config),
        changed: changedKeys(i ? (rows[i - 1]!.config as Record<string, unknown>) : null, r.config as Record<string, unknown>),
        state: r.id === current ? ('CURRENT' as const) : from > today ? ('FUTURE' as const) : ('PAST' as const),
      }
    })
    .reverse()
}

/**
 * Lưu quy tắc thành phiên bản mới có ngày hiệu lực (Backend Schema 6.3). Ngày hiệu lực không được ở quá khứ
 * để không làm thay đổi kết quả đã tính; trùng ngày với phiên bản chưa hiệu lực (hoặc hôm nay) → ghi đè bản đó.
 */
export async function saveRuleSet(actor: Actor, input: { effectiveFrom: DateKey; config: RuleSet }) {
  assertRole(actor, 'ADMIN')
  const today = todayKey()
  if (input.effectiveFrom < today) throw new BusinessError('Ngày hiệu lực không được trước hôm nay — quy tắc mới không áp dụng ngược cho dữ liệu đã tính.', { effectiveFrom: 'Chọn từ hôm nay trở đi.' })
  const shift = await db.shift.findUnique({ where: { id: input.config.defaultShiftId }, select: { isActive: true } })
  if (!shift?.isActive) throw new BusinessError('Ca mặc định không tồn tại hoặc đã ngừng sử dụng.', { defaultShiftId: 'Chọn ca đang sử dụng.' })
  if (input.config.topApproverEmployeeId) {
    const e = await db.employee.findUnique({ where: { id: input.config.topApproverEmployeeId }, select: { status: true } })
    if (e?.status !== 'ACTIVE') throw new BusinessError('Người duyệt cấp cao nhất phải là nhân viên đang làm việc.', { topApproverEmployeeId: 'Chọn nhân viên đang làm việc.' })
  }
  const previous = await getRulesAt(input.effectiveFrom).catch(() => null)
  const existing = await db.ruleSet.findUnique({ where: { effectiveFrom: dbDate(input.effectiveFrom) } })
  const row = existing
    ? await db.ruleSet.update({ where: { id: existing.id }, data: { config: input.config, createdBy: actor.userId } })
    : await db.ruleSet.create({ data: { effectiveFrom: dbDate(input.effectiveFrom), config: input.config, createdBy: actor.userId } })
  const keys = changedKeys(previous as Record<string, unknown> | null, input.config as unknown as Record<string, unknown>)
  await audit(actor, existing ? 'rules.update' : 'rules.create', { type: 'rule_set', id: row.id }, {
    before: previous ? Object.fromEntries(keys.map((k) => [k, (previous as Record<string, unknown>)[k]])) : null,
    after: { effectiveFrom: input.effectiveFrom, ...Object.fromEntries(keys.map((k) => [k, (input.config as Record<string, unknown>)[k]])) },
  })
  return { id: row.id, changed: keys }
}
