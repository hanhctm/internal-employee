import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasRole, isInManagedScope, scopeEmployeeWhere, type Actor } from '@/server/actor'
import { COUNTS_TOWARD_THRESHOLD } from '@/server/rules/late-status'
import { lateStatusChanged } from './late'
import { recomputeAttendance } from './attendance-engine'
import type { LeaveInput, ShiftInput } from '@/lib/schemas/attendance'
import { dateKeyOfDbDate, dbDate, dbTime, hhmmOfDbTime, monthRange, todayKey, type DateKey } from '@/lib/time'

// ───────────── Quyền xem bảng công ─────────────

/** Bảng công của một người: chính mình, HR/LEADER, hoặc quản lý trong phạm vi. */
export async function assertCanViewAttendance(actor: Actor, employeeId: string) {
  if (employeeId === actor.employeeId || hasRole(actor, 'HR', 'LEADER')) return
  if (await isInManagedScope(actor, employeeId)) return
  throw new ForbiddenError()
}

/** Bảng công tháng (FR-6.5). */
export async function monthlyTimesheet(actor: Actor, employeeId: string, month: string) {
  await assertCanViewAttendance(actor, employeeId)
  const { from, to } = monthRange(month)
  const [emp, days, incidents, sessions] = await Promise.all([
    db.employee.findUnique({ where: { id: employeeId }, select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } }),
    db.attendanceDay.findMany({ where: { employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) } }, orderBy: { workDate: 'asc' } }),
    db.lateIncident.findMany({ where: { employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) } }, select: { id: true, workDate: true, status: true, minutesLate: true, countsTowardThreshold: true } }),
    db.makeupSession.findMany({ where: { employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) }, request: { status: 'COMPLETED' } }, select: { actualMinutes: true } }),
  ])
  if (!emp) throw new NotFoundError()
  const incByDay = new Map(incidents.map((i) => [dateKeyOfDbDate(i.workDate), i]))
  const rows = days.map((d) => {
    const key = dateKeyOfDbDate(d.workDate)
    return { date: key, dayType: d.dayType, firstIn: d.firstIn, lastOut: d.lastOut, minutesLate: d.minutesLate, minutesEarly: d.minutesEarly, isAbsent: d.isAbsent, incident: incByDay.get(key) ?? null }
  })
  const workDays = days.filter((d) => (d.dayType === 'WORKDAY' || d.dayType === 'HALF_LEAVE' || d.dayType === 'TRIP' || d.dayType === 'MAKEUP') && !d.isAbsent).length
  const counted = incidents.filter((i) => (COUNTS_TOWARD_THRESHOLD as readonly string[]).includes(i.status)).length
  return {
    employee: emp,
    rows,
    summary: {
      workDays,
      absentDays: days.filter((d) => d.isAbsent).length,
      lateCount: incidents.filter((i) => i.status !== 'CANCELLED').length,
      counted,
      lateMinutes: incidents.filter((i) => i.status !== 'CANCELLED').reduce((a, i) => a + i.minutesLate, 0),
      madeUpMinutes: sessions.reduce((a, s) => a + (s.actualMinutes ?? 0), 0),
    },
  }
}

/** Lượt trễ chờ giải trình của tôi (khối “Việc cần làm”). */
export async function myPendingLates(employeeId: string) {
  return db.lateIncident.findMany({
    where: { employeeId, status: 'PENDING' },
    orderBy: { explanationDueAt: 'asc' },
    select: { id: true, workDate: true, minutesLate: true, explanationDueAt: true },
  })
}

/** Số liệu tháng này của một nhân viên (dashboard). */
export async function myMonthStats(employeeId: string, month: string) {
  const { from, to } = monthRange(month)
  const inc = await db.lateIncident.findMany({ where: { employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) }, status: { not: 'CANCELLED' } }, select: { status: true, minutesLate: true } })
  return {
    lateCount: inc.length,
    counted: inc.filter((i) => (COUNTS_TOWARD_THRESHOLD as readonly string[]).includes(i.status)).length,
    lateMinutes: inc.reduce((a, i) => a + i.minutesLate, 0),
  }
}

// ───────────── Chấm công đơn vị ─────────────

export async function teamAttendance(actor: Actor, f: { month: string; unitId?: string; q?: string }) {
  if (!hasRole(actor, 'HR', 'LEADER') && !actor.managedUnitPaths.length) throw new ForbiddenError()
  const { from, to } = monthRange(f.month)
  const unitPath = f.unitId && /^[0-9a-f-]{36}$/.test(f.unitId) ? (await db.orgUnit.findUnique({ where: { id: f.unitId }, select: { path: true } }))?.path : undefined
  const scope = hasRole(actor, 'HR', 'LEADER') ? {} : scopeEmployeeWhere(actor)
  const emps = await db.employee.findMany({
    where: {
      AND: [
        scope,
        { OR: [{ status: 'ACTIVE' }, { leftOn: { gte: dbDate(from) } }] },
        { hireDate: { lte: dbDate(to) } },
        unitPath ? { orgUnit: { path: { startsWith: unitPath } } } : {},
        f.q ? { OR: [{ fullName: { contains: f.q, mode: 'insensitive' as const } }, { code: { contains: f.q, mode: 'insensitive' as const } }] } : {},
      ],
    },
    orderBy: [{ orgUnit: { path: 'asc' } }, { code: 'asc' }],
    select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } },
  })
  const ids = emps.map((e) => e.id)
  const [dayAgg, absentAgg, incAgg, warnings] = await Promise.all([
    db.attendanceDay.groupBy({ by: ['employeeId'], where: { employeeId: { in: ids }, workDate: { gte: dbDate(from), lte: dbDate(to) }, dayType: { in: ['WORKDAY', 'HALF_LEAVE', 'TRIP', 'MAKEUP'] }, isAbsent: false }, _count: true }),
    db.attendanceDay.groupBy({ by: ['employeeId'], where: { employeeId: { in: ids }, workDate: { gte: dbDate(from), lte: dbDate(to) }, isAbsent: true }, _count: true }),
    db.lateIncident.groupBy({ by: ['employeeId', 'status'], where: { employeeId: { in: ids }, workDate: { gte: dbDate(from), lte: dbDate(to) } }, _count: true, _sum: { minutesLate: true } }),
    db.lateWarning.groupBy({ by: ['employeeId'], where: { employeeId: { in: ids }, month: dbDate(from) }, _max: { level: true } }),
  ])
  const days = new Map(dayAgg.map((d) => [d.employeeId, d._count]))
  const absent = new Map(absentAgg.map((d) => [d.employeeId, d._count]))
  const warn = new Map(warnings.map((w) => [w.employeeId, w._max.level ?? 0]))
  const inc = new Map<string, Record<string, { n: number; min: number }>>()
  for (const r of incAgg) {
    const m = inc.get(r.employeeId) ?? {}
    m[r.status] = { n: r._count, min: r._sum.minutesLate ?? 0 }
    inc.set(r.employeeId, m)
  }
  const rows = emps.map((e) => {
    const m = inc.get(e.id) ?? {}
    const n = (s: string) => m[s]?.n ?? 0
    const total = Object.entries(m).filter(([s]) => s !== 'CANCELLED').reduce((a, [, v]) => a + v.n, 0)
    const minutes = Object.entries(m).filter(([s]) => s !== 'CANCELLED').reduce((a, [, v]) => a + v.min, 0)
    return {
      ...e,
      workDays: days.get(e.id) ?? 0,
      absentDays: absent.get(e.id) ?? 0,
      lateCount: total,
      pending: n('PENDING') + n('SUBMITTED'),
      accepted: n('ACCEPTED'),
      rejected: n('REJECTED'),
      expired: n('EXPIRED'),
      madeUp: n('MADE_UP'),
      minutes,
      warningLevel: warn.get(e.id) ?? 0,
    }
  })
  return { rows }
}

// ───────────── Nghỉ có phép ─────────────

export async function listLeaves(actor: Actor, f: { month: string; q?: string; page: number }) {
  assertRole(actor, 'HR')
  const { from, to } = monthRange(f.month)
  const where = {
    fromDate: { lte: dbDate(to) },
    toDate: { gte: dbDate(from) },
    ...(f.q ? { employee: { OR: [{ fullName: { contains: f.q, mode: 'insensitive' as const } }, { code: { contains: f.q, mode: 'insensitive' as const } }] } } : {}),
  }
  const pageSize = 50
  const [total, rows] = await Promise.all([
    db.leave.count({ where }),
    db.leave.findMany({ where, orderBy: [{ fromDate: 'desc' }], skip: (f.page - 1) * pageSize, take: pageSize, include: { employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } } } }),
  ])
  return { total, page: f.page, pageSize, rows: rows.map((r) => ({ ...r, fromKey: dateKeyOfDbDate(r.fromDate), toKey: dateKeyOfDbDate(r.toDate) })) }
}

/** Tính lại ngày công một khoảng ngày (đến hôm nay) sau khi đổi nghỉ phép / công tác; lượt trễ trùng ngày → CANCELLED. */
export async function recomputeDays(employeeId: string, from: DateKey, to: DateKey) {
  const today = todayKey()
  const end = to > today ? today : to
  if (from > end) return { cancelled: 0 }
  const res = await recomputeAttendance([{ employeeId, from, to: end }], { cancelMode: 'cancellable' })
  if (res.cancelledIncidentIds.length) {
    const c = await db.lateIncident.findMany({ where: { id: { in: res.cancelledIncidentIds } }, select: { employeeId: true, workDate: true } })
    await lateStatusChanged(c.map((x) => ({ employeeId: x.employeeId, workDate: dateKeyOfDbDate(x.workDate) })))
  }
  return { cancelled: res.cancelledIncidentIds.length }
}

export async function upsertLeave(actor: Actor, input: LeaveInput) {
  assertRole(actor, 'HR')
  const overlap = await db.leave.findFirst({
    where: { employeeId: input.employeeId, fromDate: { lte: dbDate(input.toDate) }, toDate: { gte: dbDate(input.fromDate) }, ...(input.id ? { id: { not: input.id } } : {}) },
  })
  if (overlap) throw new BusinessError('Nhân viên đã có ngày nghỉ trùng khoảng ngày này.', { fromDate: 'Trùng với ngày nghỉ đã nhập.' })
  const data = { employeeId: input.employeeId, fromDate: dbDate(input.fromDate), toDate: dbDate(input.toDate), part: input.part, leaveType: input.leaveType, note: input.note ?? null }
  let before: { fromDate: DateKey; toDate: DateKey } | null = null
  let id = input.id
  if (input.id) {
    const old = await db.leave.findUnique({ where: { id: input.id } })
    if (!old) throw new NotFoundError()
    before = { fromDate: dateKeyOfDbDate(old.fromDate), toDate: dateKeyOfDbDate(old.toDate) }
    await db.leave.update({ where: { id: input.id }, data })
  } else {
    id = (await db.leave.create({ data: { ...data, createdBy: actor.userId } })).id
  }
  await audit(actor, input.id ? 'leave.update' : 'leave.create', { type: 'leave', id }, { before, after: { ...input } })
  const from = before && before.fromDate < input.fromDate ? before.fromDate : input.fromDate
  const to = before && before.toDate > input.toDate ? before.toDate : input.toDate
  return recomputeDays(input.employeeId, from, to)
}

export async function deleteLeave(actor: Actor, id: string) {
  assertRole(actor, 'HR')
  const old = await db.leave.findUnique({ where: { id } })
  if (!old) throw new NotFoundError()
  await db.leave.delete({ where: { id } })
  await audit(actor, 'leave.delete', { type: 'leave', id }, { before: { employeeId: old.employeeId, fromDate: dateKeyOfDbDate(old.fromDate), toDate: dateKeyOfDbDate(old.toDate) } })
  await recomputeDays(old.employeeId, dateKeyOfDbDate(old.fromDate), dateKeyOfDbDate(old.toDate))
}

// ───────────── Ca làm việc ─────────────

export async function listShifts() {
  const rows = await db.shift.findMany({ orderBy: [{ isActive: 'desc' }, { name: 'asc' }], include: { assignments: { include: { orgUnit: { select: { name: true } }, employee: { select: { code: true, fullName: true } } }, orderBy: { effectiveFrom: 'desc' } } } })
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    startTime: hhmmOfDbTime(s.startTime),
    endTime: hhmmOfDbTime(s.endTime),
    breakStart: hhmmOfDbTime(s.breakStart),
    breakEnd: hhmmOfDbTime(s.breakEnd),
    weekdays: s.weekdays,
    graceMinutes: s.graceMinutes,
    isActive: s.isActive,
    assignments: s.assignments.map((a) => ({
      id: a.id,
      target: a.orgUnit ? `Đơn vị: ${a.orgUnit.name}` : a.employee ? `${a.employee.code} · ${a.employee.fullName}` : '—',
      effectiveFrom: dateKeyOfDbDate(a.effectiveFrom),
      effectiveTo: a.effectiveTo ? dateKeyOfDbDate(a.effectiveTo) : null,
    })),
  }))
}

export async function upsertShift(actor: Actor, input: ShiftInput) {
  assertRole(actor, 'ADMIN')
  const data = {
    name: input.name,
    startTime: dbTime(input.startTime),
    endTime: dbTime(input.endTime),
    breakStart: input.breakStart ? dbTime(input.breakStart) : null,
    breakEnd: input.breakEnd ? dbTime(input.breakEnd) : null,
    weekdays: [...new Set(input.weekdays)].sort(),
    graceMinutes: input.graceMinutes,
    isActive: input.isActive,
  }
  if (input.id) {
    const rules = await db.ruleSet.findFirst({ orderBy: { effectiveFrom: 'desc' } })
    if (!input.isActive && (rules?.config as { defaultShiftId?: string } | null)?.defaultShiftId === input.id) throw new BusinessError('Không thể ngừng ca mặc định. Hãy đổi ca mặc định trong Quy tắc trước.')
    await db.shift.update({ where: { id: input.id }, data })
  } else await db.shift.create({ data })
  await audit(actor, input.id ? 'shift.update' : 'shift.create', { type: 'shift', id: input.id ?? null }, { after: { ...input } })
}

export async function addShiftAssignment(actor: Actor, input: { shiftId: string; target: 'UNIT' | 'EMPLOYEE'; orgUnitId?: string | null; employeeId?: string | null; effectiveFrom: DateKey; effectiveTo?: string | null }) {
  assertRole(actor, 'ADMIN')
  const row = await db.shiftAssignment.create({
    data: {
      shiftId: input.shiftId,
      orgUnitId: input.target === 'UNIT' ? input.orgUnitId! : null,
      employeeId: input.target === 'EMPLOYEE' ? input.employeeId! : null,
      effectiveFrom: dbDate(input.effectiveFrom),
      effectiveTo: input.effectiveTo ? dbDate(input.effectiveTo) : null,
    },
  })
  await audit(actor, 'shift.assign', { type: 'shift_assignment', id: row.id }, { after: { ...input } })
}

export async function removeShiftAssignment(actor: Actor, id: string) {
  assertRole(actor, 'ADMIN')
  const old = await db.shiftAssignment.delete({ where: { id } })
  await audit(actor, 'shift.unassign', { type: 'shift_assignment', id }, { before: { shiftId: old.shiftId, orgUnitId: old.orgUnitId, employeeId: old.employeeId } })
}

// ───────────── Ngày lễ ─────────────

export async function listHolidays(year: number) {
  const rows = await db.holiday.findMany({ where: { date: { gte: dbDate(`${year}-01-01`), lte: dbDate(`${year}-12-31`) } }, orderBy: { date: 'asc' } })
  return rows.map((h) => ({ date: dateKeyOfDbDate(h.date), name: h.name, kind: h.kind }))
}

export async function upsertHoliday(actor: Actor, input: { date: DateKey; name: string; kind: 'HOLIDAY' | 'COMPENSATORY_OFF' | 'COMPENSATORY_WORKDAY' }, originalDate?: DateKey | null) {
  assertRole(actor, 'ADMIN', 'HR')
  if (originalDate && originalDate !== input.date) await db.holiday.delete({ where: { date: dbDate(originalDate) } })
  await db.holiday.upsert({ where: { date: dbDate(input.date) }, create: { ...input, date: dbDate(input.date) }, update: { name: input.name, kind: input.kind } })
  await audit(actor, 'holiday.upsert', { type: 'holiday', id: input.date }, { after: { ...input } })
  await recomputeDate([input.date, ...(originalDate && originalDate !== input.date ? [originalDate] : [])])
}

export async function deleteHoliday(actor: Actor, date: DateKey) {
  assertRole(actor, 'ADMIN', 'HR')
  await db.holiday.delete({ where: { date: dbDate(date) } })
  await audit(actor, 'holiday.delete', { type: 'holiday', id: date })
  await recomputeDate([date])
}

/** Ngày lễ thêm/sửa cho ngày đã qua và đã có dữ liệu → tính lại cho mọi người có dữ liệu ngày đó. */
async function recomputeDate(dates: DateKey[]) {
  const today = todayKey()
  const past = dates.filter((d) => d <= today)
  if (!past.length) return
  const rows = await db.attendanceDay.findMany({ where: { workDate: { in: past.map(dbDate) } }, select: { employeeId: true, workDate: true } })
  if (!rows.length) return
  const res = await recomputeAttendance(
    rows.map((r) => ({ employeeId: r.employeeId, from: dateKeyOfDbDate(r.workDate), to: dateKeyOfDbDate(r.workDate) })),
    { cancelMode: 'cancellable' },
  )
  if (res.cancelledIncidentIds.length) {
    const c = await db.lateIncident.findMany({ where: { id: { in: res.cancelledIncidentIds } }, select: { employeeId: true, workDate: true } })
    await lateStatusChanged(c.map((x) => ({ employeeId: x.employeeId, workDate: dateKeyOfDbDate(x.workDate) })))
  }
}
