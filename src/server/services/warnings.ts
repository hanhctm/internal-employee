import { db } from '@/server/db'
import { ForbiddenError, hasRole, scopeEmployeeWhere, type Actor } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { notify, usersOfEmployees, usersWithRole } from '@/server/notify'
import { evaluateWarningLevels } from '@/server/rules/warnings'
import { getRulesAt } from './rules'
import { resolveApproverFor } from './attendance-engine'
import { addMonthsKey, dbDate, fmtMonth, monthRange, type DateKey } from '@/lib/time'

export const WARNING_LEVEL_LABEL = { 1: 'Mức 1 — Nhắc nhở', 2: 'Mức 2 — Cảnh báo', 3: 'Mức 3 — Lặp lại' } as const

const LEVEL_TEXT: Record<1 | 2 | 3, string> = {
  1: 'Đây là nhắc nhở mức 1. Nếu tiếp tục đi trễ không được chấp nhận, bạn sẽ bị cảnh báo mức 2 và xếp loại tháng có thể bị ảnh hưởng.',
  2: 'Đây là cảnh báo mức 2: xếp loại tháng này được gợi ý tối đa loại C.',
  3: 'Nhân viên đã bị cảnh báo mức 2 hai tháng liên tiếp và được đưa vào danh sách xem xét kỷ luật.',
}

/** Tháng của một ngày dạng yyyy-mm. */
const ymOf = (d: DateKey) => d.slice(0, 7)

/**
 * Đánh giá ngưỡng cảnh báo cho một nhân viên trong một tháng (Backend Schema 6.6).
 * Mỗi mức chỉ ghi + gửi 1 lần/người/tháng (UNIQUE + ON CONFLICT); không xóa cảnh báo khi số lượt giảm.
 * Trả các mức vừa được tạo mới.
 */
export async function evaluateWarnings(employeeId: string, ym: string): Promise<(1 | 2 | 3)[]> {
  const { from, to } = monthRange(ym)
  const prevFrom = monthRange(ymOf(addMonthsKey(from, -1))).from
  const [rules, agg, prevL2] = await Promise.all([
    getRulesAt(from),
    db.lateIncident.aggregate({
      where: { employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) }, countsTowardThreshold: true },
      _count: true,
      _sum: { minutesLate: true },
    }),
    db.lateWarning.count({ where: { employeeId, month: dbDate(prevFrom), level: 2 } }),
  ])
  const counted = agg._count
  const totalMinutes = agg._sum.minutesLate ?? 0
  const reached = evaluateWarningLevels({ counted, totalMinutes, prevMonthHasLevel2: prevL2 > 0 }, rules.warningLevels)
  const created: (1 | 2 | 3)[] = []
  for (const level of reached) {
    const rows = await db.$queryRaw<{ id: string }[]>`
      INSERT INTO late_warnings (employee_id, month, level, counted_incidents, total_minutes)
      VALUES (${employeeId}::uuid, ${from}::date, ${level}::smallint, ${counted}, ${totalMinutes})
      ON CONFLICT (employee_id, month, level) DO NOTHING
      RETURNING id`
    if (rows.length) {
      created.push(level)
      await sendWarning(employeeId, ym, level, counted, totalMinutes)
    }
  }
  return created
}

/** Gọi sau mọi lần lượt trễ đổi trạng thái: đánh giá lại mỗi cặp (nhân viên, tháng) một lần. */
export async function evaluateWarningsFor(changes: { employeeId: string; workDate: DateKey }[]) {
  const seen = new Set<string>()
  for (const c of changes) {
    const key = `${c.employeeId}|${ymOf(c.workDate)}`
    if (seen.has(key)) continue
    seen.add(key)
    await evaluateWarnings(c.employeeId, ymOf(c.workDate))
  }
}

/** Người nhận theo PRD 5.7.3: M1 nhân viên + CC quản lý; M2 nhân viên + quản lý + HR; M3 HR + LEADER. */
async function sendWarning(employeeId: string, ym: string, level: 1 | 2 | 3, counted: number, totalMinutes: number) {
  const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { fullName: true } })
  const managerId = await resolveApproverFor(employeeId)
  const [empUsers, mgrUsers, hrUsers, leaderUsers] = await Promise.all([
    usersOfEmployees([employeeId]),
    usersOfEmployees([managerId]),
    level >= 2 ? usersWithRole('HR') : [],
    level === 3 ? usersWithRole('LEADER') : [],
  ])
  const empUser = empUsers[0]
  const title = `Cảnh báo đi trễ mức ${level} — ${emp.fullName}, tháng ${fmtMonth(ym)}`
  const body = `${counted} lượt trễ tính ngưỡng, tổng ${totalMinutes} phút.`
  const staffLink = `/team/warnings?month=${ym}`
  if (level < 3 && empUser) await notify([empUser.id], { type: 'late.warning', title: `Bạn bị ${WARNING_LEVEL_LABEL[level].toLowerCase()} đi trễ tháng ${fmtMonth(ym)}`, body, link: `/me/attendance?month=${ym}` })
  const staff = [...(level < 3 ? mgrUsers : []), ...hrUsers, ...leaderUsers].filter((u) => u.employeeId !== employeeId)
  await notify(staff.map((u) => u.id), { type: 'late.warning', title, body, link: staffLink })

  const to = level < 3 ? (empUser ? [empUser.email] : []) : [...hrUsers, ...leaderUsers].map((u) => u.email)
  const cc = level < 3 ? [...mgrUsers, ...hrUsers].filter((u) => u.employeeId !== employeeId).map((u) => u.email) : []
  const primary = to.length ? to : cc
  if (!primary.length) return
  await enqueueEmail({
    template: 'late-warning',
    to: primary,
    cc: to.length ? cc : [],
    dedupeKey: `warning:${employeeId}:${ym}:L${level}`,
    data: {
      ho_ten: level < 3 && empUser ? emp.fullName : 'Anh/Chị',
      nhan_vien: level < 3 && empUser ? 'bạn' : emp.fullName,
      muc: String(level),
      thang: fmtMonth(ym),
      so_luot: String(counted),
      tong_phut: String(totalMinutes),
      noi_dung_muc: LEVEL_TEXT[level],
      link: appUrl(level < 3 && empUser ? `/me/attendance?month=${ym}` : staffLink),
    },
  })
}

/** Mức cảnh báo cao nhất trong tháng của nhiều nhân viên. */
export async function warningLevels(employeeIds: string[], ym: string): Promise<Map<string, number>> {
  if (!employeeIds.length) return new Map()
  const rows = await db.lateWarning.groupBy({ by: ['employeeId'], where: { employeeId: { in: employeeIds }, month: dbDate(monthRange(ym).from) }, _max: { level: true } })
  return new Map(rows.map((r) => [r.employeeId, r._max.level ?? 0]))
}

/** Danh sách cảnh báo trong tháng (FR-6.13): quản lý trong phạm vi, HR/LEADER toàn đơn vị. */
export async function listWarnings(actor: Actor, f: { month: string; level?: number; q?: string }) {
  if (!hasRole(actor, 'HR', 'LEADER') && !actor.managedUnitPaths.length) throw new ForbiddenError()
  const scope = hasRole(actor, 'HR', 'LEADER') ? {} : scopeEmployeeWhere(actor)
  const rows = await db.lateWarning.findMany({
    where: {
      month: dbDate(monthRange(f.month).from),
      employee: {
        AND: [scope, f.q ? { OR: [{ fullName: { contains: f.q, mode: 'insensitive' as const } }, { code: { contains: f.q, mode: 'insensitive' as const } }] } : {}],
      },
    },
    orderBy: [{ level: 'desc' }, { sentAt: 'asc' }],
    select: { employeeId: true, level: true, countedIncidents: true, totalMinutes: true, sentAt: true, employee: { select: { code: true, fullName: true, orgUnit: { select: { name: true } } } } },
  })
  // Mỗi người một dòng: mức cao nhất, số liệu tại lúc đạt mức đó, ngày gửi mức đó
  const byEmp = new Map<string, (typeof rows)[number] & { firstSentAt: Date }>()
  for (const r of rows) {
    const cur = byEmp.get(r.employeeId)
    if (!cur) byEmp.set(r.employeeId, { ...r, firstSentAt: r.sentAt })
    else if (r.sentAt < cur.firstSentAt) cur.firstSentAt = r.sentAt
  }
  // Số liệu hiện tại (có thể giảm khi giải trình được chấp nhận sau đó)
  const ids = [...byEmp.keys()]
  const { from, to } = monthRange(f.month)
  const now = await db.lateIncident.groupBy({
    by: ['employeeId'],
    where: { employeeId: { in: ids }, workDate: { gte: dbDate(from), lte: dbDate(to) }, countsTowardThreshold: true },
    _count: true,
    _sum: { minutesLate: true },
  })
  const cur = new Map(now.map((x) => [x.employeeId, { counted: x._count, minutes: x._sum.minutesLate ?? 0 }]))
  const all = [...byEmp.values()].map((r) => ({ ...r, currentCounted: cur.get(r.employeeId)?.counted ?? 0, currentMinutes: cur.get(r.employeeId)?.minutes ?? 0 }))
  const counts = { 1: 0, 2: 0, 3: 0 } as Record<1 | 2 | 3, number>
  for (const r of all) counts[r.level as 1 | 2 | 3]++
  return { rows: f.level ? all.filter((r) => r.level === f.level) : all, counts, total: all.length }
}
