import { db } from '@/server/db'
import { hasRole, scopeEmployeeWhere, type Actor } from '@/server/actor'
import { COUNTS_TOWARD_THRESHOLD } from '@/server/rules/late-status'
import { profileWarnings } from './employees'
import { myMonthStats, myPendingLates } from './attendance'
import { inboxCount } from './inbox'
import { getRules } from './rules'
import { employeeRatings, openPeriodProgress } from './ratings'
import { abroadToday } from './trips'
import { dateKeyOfDbDate, dbDate, fmtDateKey, fmtMonth, monthRange, todayKey } from '@/lib/time'

export type TodoItem = { kind: 'late' | 'makeup' | 'trip' | 'profile' | 'rating'; title: string; detail?: string; href: string; dueAt?: Date }

/** Khối “Việc cần làm” + thẻ số liệu tháng của chính mình (App Flow 4). */
export async function myOverview(actor: Actor) {
  const me = actor.employeeId
  if (!me) return null
  const month = todayKey().slice(0, 7)
  const [lates, makeups, trips, emp, stats, rules, lastRating, period, lastAward] = await Promise.all([
    myPendingLates(me),
    db.makeupRequest.findMany({ where: { employeeId: me, status: 'NEEDS_INFO' }, select: { id: true } }),
    db.tripMember.findMany({ where: { employeeId: me, reportSubmittedAt: null, trip: { status: 'RETURNED' } }, select: { trip: { select: { id: true, purpose: true } } } }),
    db.employee.findUnique({ where: { id: me }, select: { phone: true, emailPersonal: true, socialInsuranceNo: true, identity: { select: { cccdExpiryDate: true } } } }),
    myMonthStats(me, month),
    getRules(),
    employeeRatings(me, 1),
    hasRole(actor, 'MANAGER', 'LEADER') ? openPeriodProgress(me) : null,
    db.award.findFirst({ where: { employeeId: me }, orderBy: [{ periodYear: 'desc' }, { decisionDate: 'desc' }], select: { periodYear: true, periodHalf: true, awardType: { select: { name: true } } } }),
  ])
  const todo: TodoItem[] = [
    ...lates.map((l) => ({ kind: 'late' as const, title: `Giải trình đi trễ ngày ${dateKeyOfDbDate(l.workDate).split('-').reverse().join('/')}`, detail: `${l.minutesLate} phút`, href: `/me/late/${l.id}`, dueAt: l.explanationDueAt })),
    ...makeups.map((m) => ({ kind: 'makeup' as const, title: 'Đăng ký công bù cần bổ sung', href: `/me/makeup/${m.id}` })),
    ...trips.map((t) => ({ kind: 'trip' as const, title: 'Nộp báo cáo sau chuyến công tác', detail: t.trip.purpose, href: '/me/trips' })),
  ]
  if (period?.mine && !period.mine.submitted)
    todo.push({
      kind: 'rating',
      title: `Xếp loại tháng ${fmtMonth(period.month)}`,
      detail: `Đã xếp ${period.mine.rated}/${period.mine.total} · hạn ${fmtDateKey(period.dueOn)}`,
      href: `/ratings/${period.month}`,
    })
  if (emp) {
    const w = profileWarnings(emp, emp.identity)
    if (w.missing.length) todo.push({ kind: 'profile', title: 'Hồ sơ còn thiếu thông tin', detail: w.missing.join(', '), href: '/me/profile' })
    if (w.cccdExpiring) todo.push({ kind: 'profile', title: w.cccdExpired ? 'CCCD đã hết hạn' : 'CCCD sắp hết hạn', detail: w.cccdExpiring.split('-').reverse().join('/'), href: '/me/profile?tab=identity' })
  }
  const level1 = rules.warningLevels.find((l) => l.level === 1)?.minCounted ?? 3
  return { todo, stats: { ...stats, level1, leftBeforeWarning: Math.max(0, level1 - stats.counted) }, lastRating: lastRating[0] ?? null, lastAward: lastAward ? { name: lastAward.awardType.name, period: lastAward.periodHalf ? `6 tháng ${lastAward.periodHalf === 1 ? 'đầu' : 'cuối'} năm ${lastAward.periodYear}` : `Năm ${lastAward.periodYear}` } : null }
}

/** Tổng quan quản lý (App Flow 5): việc chờ duyệt, lượt trễ đơn vị, người bị cảnh báo, top đi trễ. */
export async function managerOverview(actor: Actor) {
  if (!hasRole(actor, 'MANAGER', 'HR', 'LEADER')) return null
  const scope = hasRole(actor, 'HR', 'LEADER') ? {} : scopeEmployeeWhere(actor)
  const { from, to } = monthRange(todayKey().slice(0, 7))
  const inMonth = { workDate: { gte: dbDate(from), lte: dbDate(to) }, status: { not: 'CANCELLED' as const }, employee: scope }
  const [pending, lateCount, warned, grouped] = await Promise.all([
    inboxCount(actor),
    db.lateIncident.count({ where: inMonth }),
    db.lateWarning.groupBy({ by: ['employeeId'], where: { month: dbDate(from), employee: scope } }),
    db.lateIncident.groupBy({ by: ['employeeId'], where: inMonth, _count: true, orderBy: { _count: { employeeId: 'desc' } }, take: 5 }),
  ])
  const ids = grouped.map((g) => g.employeeId)
  const rating = actor.employeeId ? await openPeriodProgress(actor.employeeId) : null
  const [emps, counted, levels] = await Promise.all([
    db.employee.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } }),
    db.lateIncident.groupBy({ by: ['employeeId'], where: { ...inMonth, employeeId: { in: ids }, status: { in: [...COUNTS_TOWARD_THRESHOLD] } }, _count: true }),
    db.lateWarning.groupBy({ by: ['employeeId'], where: { employeeId: { in: ids }, month: dbDate(from) }, _max: { level: true } }),
  ])
  const byId = new Map(emps.map((e) => [e.id, e]))
  const c = new Map(counted.map((x) => [x.employeeId, x._count]))
  const lv = new Map(levels.map((x) => [x.employeeId, x._max.level ?? 0]))
  return {
    pending,
    lateCount,
    warnedCount: warned.length,
    rating: rating?.mine ? { month: rating.month, status: rating.status, ...rating.mine } : null,
    top: grouped.map((g) => ({ employee: byId.get(g.employeeId)!, count: g._count, counted: c.get(g.employeeId) ?? 0, level: lv.get(g.employeeId) ?? 0 })).filter((r) => r.employee),
  }
}

export async function hrOverview(actor: Actor) {
  if (!hasRole(actor, 'HR', 'LEADER')) return null
  const [active, profileReqs, last, period, abroad] = await Promise.all([
    db.employee.count({ where: { status: 'ACTIVE' } }),
    db.profileChangeRequest.count({ where: { status: 'PENDING' } }),
    db.attendanceImport.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true, status: true, createdAt: true, dateTo: true } }),
    openPeriodProgress(null),
    abroadToday(),
  ])
  return { active, profileReqs, lastImport: last, period, abroad }
}
