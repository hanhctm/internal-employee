import { Prisma } from '@/generated/prisma/client'
import { db } from '@/server/db'
import { computeDay, type ShiftLite } from '@/server/rules/late'
import { resolveShift, type ShiftAssignmentLite } from '@/server/rules/shift'
import { addWorkingDays, type HolidayKind } from '@/server/rules/working-days'
import { pickApprover, unitIdsUpward } from '@/server/rules/approver'
import type { RuleSet } from '@/server/rules/rule-set'
import { getRulesAt } from './rules'
import { addDaysKey, dateKeyOf, dateKeyOfDbDate, dbDate, eachDayKey, minutesOfDbTime, type DateKey } from '@/lib/time'

/**
 * Tính ngày công và phát hiện đi trễ (Backend Schema 6.4) cho một tập (nhân viên × khoảng ngày).
 * Dùng chung cho: job nhập chấm công, thêm/xóa nghỉ phép, đổi chuyến công tác, buổi làm bù.
 */

export type RecomputeOptions = {
  importId?: string | null
  /**
   * 'pending': lượt trễ có sẵn mà tính lại ra 0 phút chỉ hủy khi đang PENDING (nhập lại chấm công).
   * 'cancellable': hủy mọi trạng thái hủy được (nghỉ phép / công tác nhập sau).
   */
  cancelMode?: 'pending' | 'cancellable'
  now?: Date
}

export type RecomputeResult = {
  days: number
  newIncidentIds: string[]
  cancelledIncidentIds: string[]
  warnings: string[]
}

const BATCH_EMPLOYEES = 500
const CANCELLABLE = ['PENDING', 'SUBMITTED', 'REJECTED', 'EXPIRED'] as const

/** Bảng ca (id → ShiftLite). */
export async function loadShifts(): Promise<Map<string, ShiftLite>> {
  const rows = await db.shift.findMany()
  return new Map(
    rows.map((s) => [
      s.id,
      {
        id: s.id,
        startMin: minutesOfDbTime(s.startTime)!,
        endMin: minutesOfDbTime(s.endTime)!,
        breakStartMin: minutesOfDbTime(s.breakStart),
        breakEndMin: minutesOfDbTime(s.breakEnd),
        weekdays: s.weekdays,
        graceMinutes: s.graceMinutes,
      },
    ]),
  )
}

/** Lịch nghỉ lễ / nghỉ bù / làm bù trong khoảng ngày (mặc định: 2 năm quanh hôm nay). */
export async function loadHolidayMap(from?: DateKey, to?: DateKey): Promise<Map<DateKey, HolidayKind>> {
  const where = from && to ? { date: { gte: dbDate(from), lte: dbDate(to) } } : {}
  const rows = await db.holiday.findMany({ where })
  return new Map(rows.map((h) => [dateKeyOfDbDate(h.date), h.kind]))
}

/** Bộ giải ca theo ngày cho nhiều nhân viên (gán cá nhân > đơn vị gần nhất > ca mặc định). */
export async function shiftResolver(employees: { id: string; orgUnitPath: string }[], defaultShiftId: string) {
  const [assignRows, units] = await Promise.all([
    db.shiftAssignment.findMany({
      where: { OR: [{ employeeId: { in: employees.map((e) => e.id) } }, { orgUnitId: { not: null } }] },
    }),
    db.orgUnit.findMany({ select: { id: true, path: true } }),
  ])
  const unitPaths = new Map(units.map((u) => [u.id, u.path]))
  const assignments: ShiftAssignmentLite[] = assignRows.map((a) => ({
    shiftId: a.shiftId,
    orgUnitId: a.orgUnitId,
    employeeId: a.employeeId,
    effectiveFrom: dateKeyOfDbDate(a.effectiveFrom),
    effectiveTo: a.effectiveTo ? dateKeyOfDbDate(a.effectiveTo) : null,
  }))
  const byEmp = new Map(employees.map((e) => [e.id, e.orgUnitPath]))
  return (employeeId: string, date: DateKey) =>
    resolveShift({
      employeeId,
      employeeUnitPath: byEmp.get(employeeId) ?? '',
      date,
      assignments,
      unitPaths,
      defaultShiftId,
    })
}

/** Người duyệt cho nhiều nhân viên, tính trong bộ nhớ (cùng quy tắc resolveApprover). */
export async function approverResolver(rules: RuleSet) {
  const units = await db.orgUnit.findMany({ select: { id: true, managerEmployeeId: true } })
  const byId = new Map(units.map((u) => [u.id, u]))
  return (employeeId: string, unitPath: string) => {
    const chain = unitIdsUpward(unitPath)
      .map((id) => byId.get(id))
      .filter((u): u is NonNullable<typeof u> => Boolean(u))
    return pickApprover(employeeId, chain, rules.topApproverEmployeeId ?? null)
  }
}

/** Quản lý trực tiếp hiện tại của một nhân viên (Backend Schema 4.3); null nếu không xác định được. */
export async function resolveApproverFor(employeeId: string): Promise<string | null> {
  const [rules, emp] = await Promise.all([getRulesAt(), db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { orgUnit: { select: { path: true } } } })])
  return (await approverResolver(rules))(employeeId, emp.orgUnit.path)
}

/** Hạn giải trình = now + n ngày làm việc theo ca của nhân viên (Backend Schema 6.5). */
export async function explanationDueAt(employeeId: string, now: Date = new Date()): Promise<Date> {
  const rules = await getRulesAt(dateKeyOf(now))
  const emp = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { id: true, orgUnit: { select: { path: true } } } })
  const [shifts, holidays, resolve] = await Promise.all([
    loadShifts(),
    loadHolidayMap(),
    shiftResolver([{ id: emp.id, orgUnitPath: emp.orgUnit.path }], rules.defaultShiftId),
  ])
  const shift = shifts.get(resolve(emp.id, dateKeyOf(now)))
  return addWorkingDays(now, rules.explanationDeadlineWorkingDays, shift?.weekdays ?? [1, 2, 3, 4, 5], holidays)
}

type Pair = { employeeId: string; from: DateKey; to: DateKey }

/**
 * Tính lại attendance_days và lượt trễ. `targets`: mỗi nhân viên một khoảng ngày.
 * Chạy theo lô 500 nhân viên, mỗi lô một giao dịch.
 */
export async function recomputeAttendance(targets: Pair[], opts: RecomputeOptions = {}): Promise<RecomputeResult> {
  const now = opts.now ?? new Date()
  const result: RecomputeResult = { days: 0, newIncidentIds: [], cancelledIncidentIds: [], warnings: [] }
  if (!targets.length) return result
  const merged = new Map<string, Pair>()
  for (const t of targets) {
    const m = merged.get(t.employeeId)
    if (!m) merged.set(t.employeeId, { ...t })
    else {
      if (t.from < m.from) m.from = t.from
      if (t.to > m.to) m.to = t.to
    }
  }
  const all = [...merged.values()]
  const rules = await getRulesAt(dateKeyOf(now))
  const [shifts, holidays, approverOf] = await Promise.all([loadShifts(), loadHolidayMap(), approverResolver(rules)])

  for (let i = 0; i < all.length; i += BATCH_EMPLOYEES) {
    const batch = all.slice(i, i + BATCH_EMPLOYEES)
    await recomputeBatch(batch, { rules, shifts, holidays, approverOf, now, opts, result })
  }
  return result
}

async function recomputeBatch(
  batch: Pair[],
  ctx: {
    rules: RuleSet
    shifts: Map<string, ShiftLite>
    holidays: Map<DateKey, HolidayKind>
    approverOf: (employeeId: string, unitPath: string) => string | null
    now: Date
    opts: RecomputeOptions
    result: RecomputeResult
  },
) {
  const { rules, shifts, holidays, now, opts, result } = ctx
  const ids = batch.map((b) => b.employeeId)
  const minFrom = batch.reduce((a, b) => (b.from < a ? b.from : a), batch[0]!.from)
  const maxTo = batch.reduce((a, b) => (b.to > a ? b.to : a), batch[0]!.to)
  const lo = dbDate(addDaysKey(minFrom, -1))
  const hi = dbDate(addDaysKey(maxTo, 2))

  const [emps, punches, leaves, trips, sessions, incidents] = await Promise.all([
    db.employee.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, hireDate: true, orgUnit: { select: { path: true } } } }),
    db.attendancePunch.findMany({ where: { employeeId: { in: ids }, punchedAt: { gte: lo, lt: hi } }, select: { employeeId: true, punchedAt: true } }),
    db.leave.findMany({ where: { employeeId: { in: ids }, fromDate: { lte: dbDate(maxTo) }, toDate: { gte: dbDate(minFrom) } } }),
    db.tripMember.findMany({
      where: { employeeId: { in: ids }, trip: { status: { not: 'CANCELLED' }, departOn: { lte: dbDate(maxTo) }, returnOn: { gte: dbDate(minFrom) } } },
      select: { employeeId: true, trip: { select: { departOn: true, returnOn: true, actualReturnOn: true } } },
    }),
    db.makeupSession.findMany({
      where: { employeeId: { in: ids }, workDate: { gte: dbDate(minFrom), lte: dbDate(maxTo) }, request: { status: { in: ['APPROVED', 'COMPLETED', 'SHORTFALL'] } } },
      select: { employeeId: true, workDate: true, startAt: true, endAt: true },
    }),
    db.lateIncident.findMany({
      where: { employeeId: { in: ids }, workDate: { gte: dbDate(minFrom), lte: dbDate(maxTo) } },
      select: { id: true, employeeId: true, workDate: true, status: true },
    }),
  ])
  const resolve = await shiftResolver(
    emps.map((e) => ({ id: e.id, orgUnitPath: e.orgUnit.path })),
    rules.defaultShiftId,
  )
  const empById = new Map(emps.map((e) => [e.id, e]))
  const group = <T extends { employeeId: string }>(rows: T[]) => {
    const m = new Map<string, T[]>()
    for (const r of rows) (m.get(r.employeeId) ?? m.set(r.employeeId, []).get(r.employeeId)!).push(r)
    return m
  }
  const punchBy = group(punches)
  const leaveBy = group(leaves)
  const tripBy = group(trips)
  const sessionBy = group(sessions)
  const incidentByKey = new Map(incidents.map((x) => [`${x.employeeId}|${dateKeyOfDbDate(x.workDate)}`, x]))

  type DayRow = {
    employeeId: string
    workDate: DateKey
    dayType: string
    shiftId: string | null
    firstIn: Date | null
    lastOut: Date | null
    minutesLate: number
    minutesEarly: number
    isAbsent: boolean
  }
  const dayRows: DayRow[] = []
  const toCreate: { employeeId: string; workDate: DateKey; shiftStartAt: Date; firstInAt: Date; minutesLate: number; approver: string; due: Date }[] = []
  const toCancel: string[] = []
  const dueCache = new Map<string, Date>()

  for (const t of batch) {
    const emp = empById.get(t.employeeId)
    if (!emp) continue
    const hire = dateKeyOfDbDate(emp.hireDate)
    const myPunches = (punchBy.get(emp.id) ?? []).map((p) => p.punchedAt)
    for (const date of eachDayKey(t.from, t.to)) {
      if (date < hire) continue
      const shiftId = resolve(emp.id, date)
      const shift = shifts.get(shiftId) ?? null
      const dDate = dbDate(date)
      const leave = (leaveBy.get(emp.id) ?? []).find((l) => l.fromDate <= dDate && l.toDate >= dDate)
      const onTrip = (tripBy.get(emp.id) ?? []).some((m) => m.trip.departOn <= dDate && (m.trip.actualReturnOn ?? m.trip.returnOn) >= dDate)
      const mySessions = (sessionBy.get(emp.id) ?? []).filter((s) => dateKeyOfDbDate(s.workDate) === date)
      const dayPunches = myPunches.filter((p) => p.getTime() >= dDate.getTime() - 36 * 3600_000 && p.getTime() <= dDate.getTime() + 60 * 3600_000)
      const r = computeDay({
        date,
        shift,
        holidayKind: holidays.get(date) ?? null,
        leavePart: leave ? leave.part : null,
        onTrip,
        hasApprovedMakeupSession: mySessions.length > 0,
        punches: dayPunches,
        makeupWindows: mySessions.map((s) => ({ start: s.startAt, end: s.endAt })),
      })
      dayRows.push({
        employeeId: emp.id,
        workDate: date,
        dayType: r.dayType,
        shiftId: shift?.id ?? null,
        firstIn: r.firstIn,
        lastOut: r.lastOut,
        minutesLate: r.minutesLate,
        minutesEarly: r.minutesEarly,
        isAbsent: r.isAbsent,
      })

      const existing = incidentByKey.get(`${emp.id}|${date}`)
      const tracked = date >= rules.lateTrackingStartDate
      if (r.minutesLate > 0 && tracked && r.firstIn && r.expectedInAt) {
        if (!existing) {
          const approver = ctx.approverOf(emp.id, emp.orgUnit.path)
          if (!approver) {
            result.warnings.push(`${emp.code} ngày ${date}: không xác định được người duyệt, chưa tạo lượt trễ.`)
            continue
          }
          const wk = shift?.weekdays.join(',') ?? ''
          let due = dueCache.get(wk)
          if (!due) {
            due = addWorkingDays(now, rules.explanationDeadlineWorkingDays, shift?.weekdays ?? [1, 2, 3, 4, 5], holidays)
            dueCache.set(wk, due)
          }
          toCreate.push({ employeeId: emp.id, workDate: date, shiftStartAt: r.expectedInAt, firstInAt: r.firstIn, minutesLate: r.minutesLate, approver, due })
        }
      } else if (existing && existing.status !== 'CANCELLED') {
        const mode = opts.cancelMode ?? 'pending'
        const can = mode === 'pending' ? existing.status === 'PENDING' : (CANCELLABLE as readonly string[]).includes(existing.status)
        if (can) toCancel.push(existing.id)
        else if (r.minutesLate === 0) result.warnings.push(`${emp.code} ngày ${date}: tính lại không còn trễ nhưng lượt trễ đang ở trạng thái ${existing.status}, cần HR xem xét.`)
      }
    }
  }

  await db.$transaction(
    async (tx) => {
      // Upsert attendance_days theo lô (unnest) — nhanh hơn nhiều so với upsert từng dòng
      for (let i = 0; i < dayRows.length; i += 5000) {
        const chunk = dayRows.slice(i, i + 5000)
        await tx.$executeRaw`
          INSERT INTO attendance_days (employee_id, work_date, day_type, shift_id, first_in, last_out, minutes_late, minutes_early, is_absent, computed_at)
          SELECT e::uuid, d::date, t::day_type, s::uuid, fi, lo, ml, me, ab, now()
          FROM unnest(
            ${chunk.map((r) => r.employeeId)}::text[], ${chunk.map((r) => r.workDate)}::text[], ${chunk.map((r) => r.dayType)}::text[],
            ${chunk.map((r) => r.shiftId)}::text[], ${chunk.map((r) => r.firstIn)}::timestamptz[], ${chunk.map((r) => r.lastOut)}::timestamptz[],
            ${chunk.map((r) => r.minutesLate)}::int[], ${chunk.map((r) => r.minutesEarly)}::int[], ${chunk.map((r) => r.isAbsent)}::boolean[]
          ) AS x(e, d, t, s, fi, lo, ml, me, ab)
          ON CONFLICT (employee_id, work_date) DO UPDATE SET
            day_type = EXCLUDED.day_type, shift_id = EXCLUDED.shift_id, first_in = EXCLUDED.first_in, last_out = EXCLUDED.last_out,
            minutes_late = EXCLUDED.minutes_late, minutes_early = EXCLUDED.minutes_early, is_absent = EXCLUDED.is_absent, computed_at = now()`
      }
      result.days += dayRows.length

      if (toCreate.length) {
        const rows = await tx.$queryRaw<{ id: string }[]>`
          INSERT INTO late_incidents (employee_id, work_date, shift_start_at, first_in_at, minutes_late, explanation_due_at, approver_employee_id, import_id)
          SELECT e::uuid, d::date, ss, fi, ml, due, a::uuid, ${opts.importId ?? null}::uuid
          FROM unnest(
            ${toCreate.map((r) => r.employeeId)}::text[], ${toCreate.map((r) => r.workDate)}::text[], ${toCreate.map((r) => r.shiftStartAt)}::timestamptz[],
            ${toCreate.map((r) => r.firstInAt)}::timestamptz[], ${toCreate.map((r) => r.minutesLate)}::int[], ${toCreate.map((r) => r.due)}::timestamptz[],
            ${toCreate.map((r) => r.approver)}::text[]
          ) AS x(e, d, ss, fi, ml, due, a)
          ON CONFLICT (employee_id, work_date) DO NOTHING
          RETURNING id`
        result.newIncidentIds.push(...rows.map((r) => r.id))
      }
      if (toCancel.length) {
        const statuses = opts.cancelMode === 'cancellable' ? [...CANCELLABLE] : ['PENDING' as const]
        const rows = await tx.lateIncident.updateManyAndReturn({
          where: { id: { in: toCancel }, status: { in: statuses } },
          data: { status: 'CANCELLED' },
          select: { id: true },
        })
        result.cancelledIncidentIds.push(...rows.map((r) => r.id))
      }
    },
    { timeout: 120_000, maxWait: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  )
}
