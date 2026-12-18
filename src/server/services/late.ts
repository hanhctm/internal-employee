import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasRole, isInManagedScope, type Actor } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { notify, usersOfEmployees } from '@/server/notify'
import { assertOwnUpload, fileMeta } from '@/server/services/files'
import { transition, type LateStatus } from '@/server/rules/late-status'
import { addWorkingDays } from '@/server/rules/working-days'
import { minutesLate as calcMinutesLate } from '@/server/rules/late'
import { getRulesAt } from './rules'
import { evaluateWarningsFor } from './warnings'
import { recomputeSuggestions } from './ratings'
import { loadHolidayMap, loadShifts, shiftResolver } from './attendance-engine'
import { LATE_STATUS_LABEL } from '@/lib/constants'
import type { ExplanationInput } from '@/lib/schemas/attendance'
import { dateKeyOf, dateKeyOfDbDate, dbDate, fmtDateKey, fmtDeadline, fmtTime, fmtWeekdayDate, hhmmOfDbTime, instantAt, monthRange, type DateKey } from '@/lib/time'

/** Hook sau mỗi lần lượt trễ đổi trạng thái (đánh giá ngưỡng cảnh báo — Phase 7, gợi ý xếp loại — Phase 8). */
type LateChangeHook = (changes: { employeeId: string; workDate: DateKey }[]) => Promise<void>
const hooks: LateChangeHook[] = []
export function onLateStatusChanged(h: LateChangeHook) {
  hooks.push(h)
}
export async function lateStatusChanged(changes: { employeeId: string; workDate: DateKey }[]) {
  if (!changes.length) return
  // Đánh giá ngưỡng ngay (không qua hàng đợi) để kết quả nhất quán ngay sau thao tác
  await evaluateWarningsFor(changes)
  // Kỳ xếp loại còn mở → tính lại gợi ý (Backend Schema 6.7)
  await recomputeSuggestions(changes)
  for (const h of hooks) await h(changes)
}

/** Lượt thứ N trong tháng (không tính lượt đã hủy). */
async function nthInMonth(employeeId: string, workDate: Date) {
  const { from } = monthRange(dateKeyOfDbDate(workDate).slice(0, 7))
  return db.lateIncident.count({ where: { employeeId, workDate: { gte: dbDate(from), lte: workDate }, status: { not: 'CANCELLED' } } })
}

/** Mail “Giải trình ngay” + thông báo cho các lượt trễ mới (idempotent theo dedupeKey). Trả số mail đã xếp hàng. */
export async function notifyNewIncidents(ids: string[]): Promise<number> {
  if (!ids.length) return 0
  const rows = await db.lateIncident.findMany({
    where: { id: { in: ids } },
    select: { id: true, employeeId: true, workDate: true, shiftStartAt: true, firstInAt: true, minutesLate: true, explanationDueAt: true, employee: { select: { fullName: true } } },
  })
  const users = new Map((await usersOfEmployees(rows.map((r) => r.employeeId))).map((u) => [u.employeeId, u]))
  let queued = 0
  for (const r of rows) {
    const u = users.get(r.employeeId)
    if (!u) continue
    const day = dateKeyOfDbDate(r.workDate)
    await notify([u.id], {
      type: 'late.request',
      title: `Giải trình đi trễ ngày ${fmtDateKey(day)} (${r.minutesLate} phút)`,
      body: `Hạn giải trình: ${fmtDeadline(r.explanationDueAt)}`,
      link: `/me/late/${r.id}`,
    })
    const id = await enqueueEmail({
      template: 'late-explanation-request',
      to: u.email,
      dedupeKey: `late-request:${r.id}`,
      data: {
        ho_ten: r.employee.fullName,
        ngay: fmtWeekdayDate(day),
        gio_vao: fmtTime(r.firstInAt),
        gio_ca: fmtTime(r.shiftStartAt),
        so_phut: String(r.minutesLate),
        lan_thu: String(await nthInMonth(r.employeeId, r.workDate)),
        han_giai_trinh: fmtDeadline(r.explanationDueAt),
        link: appUrl(`/me/late/${r.id}`),
      },
    })
    if (id) queued++
  }
  return queued
}

const incidentSelect = {
  id: true,
  employeeId: true,
  workDate: true,
  shiftStartAt: true,
  firstInAt: true,
  minutesLate: true,
  status: true,
  explanationDueAt: true,
  approverEmployeeId: true,
  createdAt: true,
  employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } },
  approver: { select: { id: true, fullName: true } },
  explanation: {
    select: {
      reasonCode: true,
      content: true,
      actualInTime: true,
      evidenceFileId: true,
      submittedAt: true,
      decision: true,
      decisionNote: true,
      decidedBy: true,
      decidedAt: true,
      reason: { select: { name: true } },
    },
  },
} as const

export async function lateReasons() {
  return db.lateReason.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { code: true, name: true, requiresActualTime: true } })
}

/** Trang /me/late/[id]: chỉ chủ lượt trễ. */
export async function getMyLate(actor: Actor, id: string) {
  const r = await db.lateIncident.findUnique({ where: { id }, select: incidentSelect })
  if (!r) throw new NotFoundError('Không tìm thấy lượt đi trễ.')
  if (r.employeeId !== actor.employeeId) throw new ForbiddenError()
  const [nth, reasons, evidence, decider, makeup] = await Promise.all([
    nthInMonth(r.employeeId, r.workDate),
    lateReasons(),
    fileMeta(actor, r.explanation?.evidenceFileId),
    r.explanation?.decidedBy ? db.user.findUnique({ where: { id: r.explanation.decidedBy }, select: { name: true } }) : null,
    db.makeupTarget.findFirst({ where: { lateIncidentId: r.id }, select: { makeupRequestId: true } }),
  ])
  return {
    ...r,
    workDateKey: dateKeyOfDbDate(r.workDate),
    nth,
    reasons,
    evidence,
    deciderName: decider?.name ?? null,
    makeupRequestId: makeup?.makeupRequestId ?? null,
    overdue: r.status === 'PENDING' && r.explanationDueAt <= new Date(),
    canEdit: (r.status === 'PENDING' && r.explanationDueAt > new Date()) || r.status === 'SUBMITTED',
    actualInHHmm: r.explanation?.actualInTime ? hhmmOfDbTime(r.explanation.actualInTime) : '',
  }
}

/** Nhân viên gửi / sửa giải trình (FR-6.7, 6.11). */
export async function submitExplanation(actor: Actor, input: ExplanationInput) {
  const r = await db.lateIncident.findUnique({ where: { id: input.id }, select: { ...incidentSelect, approverEmployeeId: true } })
  if (!r) throw new NotFoundError('Không tìm thấy lượt đi trễ.')
  if (r.employeeId !== actor.employeeId) throw new ForbiddenError()
  if (r.status === 'PENDING' && r.explanationDueAt <= new Date())
    throw new BusinessError(`Đã quá hạn giải trình lúc ${fmtDeadline(r.explanationDueAt)}. Bạn có thể đăng ký công bù.`)
  if (r.status !== 'PENDING' && r.status !== 'SUBMITTED') throw new BusinessError('Lượt trễ này không còn nhận giải trình.')
  const reason = await db.lateReason.findUnique({ where: { code: input.reasonCode } })
  if (!reason || !reason.isActive) throw new BusinessError('Nhóm lý do không hợp lệ.', { reasonCode: 'Chọn nhóm lý do.' })
  let actualInTime: Date | null = null
  if (reason.requiresActualTime) {
    if (!input.actualInTime) throw new BusinessError('Nhập giờ vào thực tế.', { actualInTime: 'Nhập giờ vào thực tế.' })
    const [h, m] = input.actualInTime.split(':').map(Number) as [number, number]
    const at = instantAt(dateKeyOfDbDate(r.workDate), h * 60 + m)
    if (at.getTime() > Math.floor(r.firstInAt.getTime() / 60000) * 60000)
      throw new BusinessError('Giờ vào thực tế không được muộn hơn giờ chấm công.', { actualInTime: `Không muộn hơn ${fmtTime(r.firstInAt)}.` })
    actualInTime = new Date(`1970-01-01T${input.actualInTime}:00.000Z`)
  }
  if (input.evidenceFileId) await assertOwnUpload(actor, input.evidenceFileId, 'evidence')
  const first = r.status === 'PENDING'
  const data = { reasonCode: reason.code, content: input.content, actualInTime, evidenceFileId: input.evidenceFileId ?? null, submittedAt: new Date() }
  await db.$transaction(async (tx) => {
    const n = await tx.lateIncident.updateMany({ where: { id: r.id, status: { in: ['PENDING', 'SUBMITTED'] } }, data: { status: transition(r.status as LateStatus, 'SUBMIT') } })
    if (!n.count) throw new BusinessError('Lượt trễ vừa được xử lý. Vui lòng tải lại trang.')
    await tx.lateExplanation.upsert({ where: { lateIncidentId: r.id }, create: { lateIncidentId: r.id, ...data }, update: data })
    await audit(actor, first ? 'late.explain' : 'late.explain_update', { type: 'late_incident', id: r.id }, { after: { reasonCode: reason.code }, tx })
  })
  const [approverUser] = await usersOfEmployees([r.approverEmployeeId])
  if (approverUser && first) {
    await notify([approverUser.id], {
      type: 'late.submitted',
      title: `${r.employee.fullName} gửi giải trình đi trễ ngày ${fmtDateKey(dateKeyOfDbDate(r.workDate))}`,
      body: reason.name,
      link: `/inbox?type=late&id=late:${r.id}`,
    })
    await enqueueEmail({
      template: 'late-explanation-submitted',
      to: approverUser.email,
      dedupeKey: `late-submitted:${r.id}`,
      optional: true,
      data: {
        ho_ten: approverUser.name,
        nhan_vien: r.employee.fullName,
        ngay: fmtWeekdayDate(dateKeyOfDbDate(r.workDate)),
        so_phut: String(r.minutesLate),
        ly_do: reason.name,
        link: appUrl(`/inbox?type=late&id=late:${r.id}`),
      },
    })
  }
  return { id: r.id }
}

/** Người được xem chi tiết để duyệt: người duyệt được giao, HR, LEADER, quản lý trong phạm vi. */
async function canSeeLate(actor: Actor, r: { employeeId: string; approverEmployeeId: string }) {
  if (actor.employeeId && r.approverEmployeeId === actor.employeeId) return true
  if (hasRole(actor, 'HR', 'LEADER')) return true
  return isInManagedScope(actor, r.employeeId)
}

/** Chi tiết trong drawer hộp việc: kèm lịch sử trễ của người đó trong tháng. */
export async function getLateForReview(actor: Actor, id: string) {
  const r = await db.lateIncident.findUnique({ where: { id }, select: incidentSelect })
  if (!r) throw new NotFoundError('Không tìm thấy lượt đi trễ.')
  if (!(await canSeeLate(actor, r))) throw new ForbiddenError()
  const { from, to } = monthRange(dateKeyOfDbDate(r.workDate).slice(0, 7))
  const [month, evidence, decider] = await Promise.all([
    db.lateIncident.findMany({
      where: { employeeId: r.employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) } },
      orderBy: { workDate: 'asc' },
      select: { id: true, workDate: true, minutesLate: true, status: true },
    }),
    fileMeta(actor, r.explanation?.evidenceFileId),
    r.explanation?.decidedBy ? db.user.findUnique({ where: { id: r.explanation.decidedBy }, select: { name: true } }) : null,
  ])
  return {
    ...r,
    workDateKey: dateKeyOfDbDate(r.workDate),
    evidence,
    deciderName: decider?.name ?? null,
    actualInHHmm: r.explanation?.actualInTime ? hhmmOfDbTime(r.explanation.actualInTime) : '',
    month: month.map((m) => ({ ...m, workDateKey: dateKeyOfDbDate(m.workDate) })),
    canReview: r.status === 'SUBMITTED' && r.approverEmployeeId === actor.employeeId,
  }
}

/** Duyệt giải trình (một hoặc hàng loạt). Chống duyệt trùng bằng UPDATE … WHERE status='SUBMITTED'. */
export async function reviewExplanations(actor: Actor, input: { ids: string[]; decision: 'ACCEPT' | 'REJECT'; note?: string | null }) {
  const me = actor.employeeId
  if (!me) throw new ForbiddenError()
  const accept = input.decision === 'ACCEPT'
  const decided = await db.$transaction(async (tx) => {
    const rows = await tx.lateIncident.updateManyAndReturn({
      where: { id: { in: input.ids }, status: 'SUBMITTED', approverEmployeeId: me, employeeId: { not: me } },
      data: { status: accept ? 'ACCEPTED' : 'REJECTED' },
      select: { id: true, employeeId: true, workDate: true, shiftStartAt: true },
    })
    if (!rows.length) return []
    const now = new Date()
    await tx.lateExplanation.updateMany({
      where: { lateIncidentId: { in: rows.map((r) => r.id) } },
      data: { decision: accept ? 'ACCEPTED' : 'REJECTED', decisionNote: input.note ?? null, decidedBy: actor.userId, decidedAt: now },
    })
    // FR-6.11: “Quên chấm công” được chấp nhận → giờ vào thực tế thay giờ máy chấm công
    if (accept) {
      const forgot = await tx.lateExplanation.findMany({
        where: { lateIncidentId: { in: rows.map((r) => r.id) }, actualInTime: { not: null } },
        select: { lateIncidentId: true, actualInTime: true },
      })
      for (const f of forgot) {
        const inc = rows.find((r) => r.id === f.lateIncidentId)!
        const day = dateKeyOfDbDate(inc.workDate)
        const at = instantAt(day, f.actualInTime!.getUTCHours() * 60 + f.actualInTime!.getUTCMinutes())
        const shift = await tx.attendanceDay.findUnique({ where: { employeeId_workDate: { employeeId: inc.employeeId, workDate: inc.workDate } }, select: { shift: { select: { graceMinutes: true } } } })
        await tx.attendanceDay.updateMany({
          where: { employeeId: inc.employeeId, workDate: inc.workDate },
          data: { firstIn: at, minutesLate: calcMinutesLate(at, inc.shiftStartAt, shift?.shift?.graceMinutes ?? 5) },
        })
      }
    }
    for (const r of rows) await audit(actor, accept ? 'late.accept' : 'late.reject', { type: 'late_incident', id: r.id }, { after: { note: input.note ?? null }, tx })
    return rows
  })
  if (!decided.length) throw new BusinessError('Không có lượt nào được xử lý: có thể đã được duyệt trước đó hoặc bạn không phải người duyệt.')
  const full = await db.lateIncident.findMany({ where: { id: { in: decided.map((d) => d.id) } }, select: { id: true, employeeId: true, workDate: true, employee: { select: { fullName: true } } } })
  const users = new Map((await usersOfEmployees(full.map((r) => r.employeeId))).map((u) => [u.employeeId, u]))
  for (const r of full) {
    const u = users.get(r.employeeId)
    if (!u) continue
    const day = dateKeyOfDbDate(r.workDate)
    await notify([u.id], { type: 'late.decision', title: `Giải trình ngày ${fmtDateKey(day)} ${accept ? 'được chấp nhận' : 'không được chấp nhận'}`, body: input.note ?? null, link: `/me/late/${r.id}` })
    await enqueueEmail({
      template: 'late-explanation-decision',
      to: u.email,
      dedupeKey: `late-decision:${r.id}`,
      data: {
        ho_ten: r.employee.fullName,
        ngay: fmtWeekdayDate(day),
        ket_qua: accept ? 'chấp nhận' : 'không chấp nhận',
        ghi_chu: input.note ? `Ghi chú của quản lý: ${input.note}` : '',
        link: appUrl(`/me/late/${r.id}`),
      },
    })
  }
  await lateStatusChanged(full.map((r) => ({ employeeId: r.employeeId, workDate: dateKeyOfDbDate(r.workDate) })))
  return { count: decided.length, names: full.map((r) => r.employee.fullName) }
}

/** HR chuyển người duyệt (người duyệt nghỉ, đổi quản lý…). Chỉ lượt chưa có kết quả. */
export async function reassignApprover(actor: Actor, input: { ids: string[]; approverEmployeeId: string; note?: string | null }) {
  assertRole(actor, 'HR')
  const target = await db.employee.findUnique({ where: { id: input.approverEmployeeId }, select: { id: true, status: true, fullName: true, user: { select: { isActive: true } } } })
  if (!target || target.status !== 'ACTIVE' || !target.user?.isActive) throw new BusinessError('Người duyệt mới phải là nhân viên đang làm việc và có tài khoản.')
  const rows = await db.lateIncident.findMany({ where: { id: { in: input.ids }, status: { in: ['PENDING', 'SUBMITTED'] } }, select: { id: true, employeeId: true, approverEmployeeId: true } })
  const valid = rows.filter((r) => r.employeeId !== target.id)
  if (!valid.length) throw new BusinessError('Không có lượt nào chuyển được (chỉ lượt chờ giải trình/chờ duyệt, và không chuyển cho chính người đi trễ).')
  await db.$transaction(async (tx) => {
    await tx.lateIncident.updateMany({ where: { id: { in: valid.map((r) => r.id) } }, data: { approverEmployeeId: target.id } })
    for (const r of valid) await audit(actor, 'late.reassign', { type: 'late_incident', id: r.id }, { before: { approverEmployeeId: r.approverEmployeeId }, after: { approverEmployeeId: target.id, note: input.note ?? null }, tx })
  })
  return { count: valid.length, name: target.fullName }
}

/**
 * Job explanation-sweep (mỗi giờ, Thứ 2–Thứ 7): nhắc 1 lần sau n ngày làm việc; quá hạn → EXPIRED.
 * Bỏ qua lượt đang dừng đồng hồ (MAKEUP_PENDING không ở trạng thái PENDING nên tự loại).
 */
export async function explanationSweep(now: Date = new Date()) {
  const rules = await getRulesAt(dateKeyOf(now))
  const expired = await db.lateIncident.updateManyAndReturn({
    where: { status: 'PENDING', explanationDueAt: { lte: now } },
    data: { status: 'EXPIRED' },
    select: { id: true, employeeId: true, workDate: true },
  })
  for (const r of expired) await audit(null, 'late.expire', { type: 'late_incident', id: r.id })
  if (expired.length) {
    const users = new Map((await usersOfEmployees(expired.map((r) => r.employeeId))).map((u) => [u.employeeId, u]))
    for (const r of expired) {
      const u = users.get(r.employeeId)
      if (u) await notify([u.id], { type: 'late.expired', title: `Lượt trễ ngày ${fmtDateKey(dateKeyOfDbDate(r.workDate))}: ${LATE_STATUS_LABEL.EXPIRED}`, link: `/me/late/${r.id}` })
    }
    await lateStatusChanged(expired.map((r) => ({ employeeId: r.employeeId, workDate: dateKeyOfDbDate(r.workDate) })))
  }

  let reminded = 0
  const candidates = await db.lateIncident.findMany({
    where: { status: 'PENDING', reminderSentAt: null, explanationDueAt: { gt: now } },
    select: { id: true, employeeId: true, workDate: true, minutesLate: true, explanationDueAt: true, createdAt: true, employee: { select: { fullName: true, orgUnit: { select: { path: true } } } } },
  })
  if (candidates.length) {
    const [shifts, holidays, resolve] = await Promise.all([
      loadShifts(),
      loadHolidayMap(),
      shiftResolver(candidates.map((c) => ({ id: c.employeeId, orgUnitPath: c.employee.orgUnit.path })), rules.defaultShiftId),
    ])
    const users = new Map((await usersOfEmployees(candidates.map((r) => r.employeeId))).map((u) => [u.employeeId, u]))
    for (const c of candidates) {
      const weekdays = shifts.get(resolve(c.employeeId, dateKeyOf(c.createdAt)))?.weekdays ?? [1, 2, 3, 4, 5]
      const remindAt = addWorkingDays(c.createdAt, rules.explanationReminderAfterWorkingDays, weekdays, holidays)
      if (remindAt > now) continue
      const claimed = await db.lateIncident.updateMany({ where: { id: c.id, reminderSentAt: null, status: 'PENDING' }, data: { reminderSentAt: now } })
      if (!claimed.count) continue
      const u = users.get(c.employeeId)
      if (!u) continue
      const day = dateKeyOfDbDate(c.workDate)
      await notify([u.id], { type: 'late.reminder', title: `Nhắc giải trình đi trễ ngày ${fmtDateKey(day)}`, body: `Hạn: ${fmtDeadline(c.explanationDueAt)}`, link: `/me/late/${c.id}` })
      await enqueueEmail({
        template: 'late-explanation-reminder',
        to: u.email,
        dedupeKey: `late-reminder:${c.id}`,
        data: { ho_ten: c.employee.fullName, ngay: fmtWeekdayDate(day), so_phut: String(c.minutesLate), han_giai_trinh: fmtDeadline(c.explanationDueAt), link: appUrl(`/me/late/${c.id}`) },
      })
      reminded++
    }
  }
  return { expired: expired.length, reminded }
}

/** Danh sách lượt trễ toàn đơn vị cho HR (/attendance/late). */
export async function listLateIncidents(actor: Actor, f: { month: string; status?: string; unitId?: string; q?: string; page: number }) {
  assertRole(actor, 'HR')
  const { from, to } = monthRange(f.month)
  const unitPath = f.unitId && /^[0-9a-f-]{36}$/.test(f.unitId) ? (await db.orgUnit.findUnique({ where: { id: f.unitId }, select: { path: true } }))?.path : undefined
  const where = {
    workDate: { gte: dbDate(from), lte: dbDate(to) },
    ...(f.status && f.status in LATE_STATUS_LABEL ? { status: f.status as LateStatus } : {}),
    employee: {
      ...(unitPath ? { orgUnit: { path: { startsWith: unitPath } } } : {}),
      ...(f.q ? { OR: [{ fullName: { contains: f.q, mode: 'insensitive' as const } }, { code: { contains: f.q, mode: 'insensitive' as const } }] } : {}),
    },
  }
  const pageSize = 50
  const [total, rows, byStatus] = await Promise.all([
    db.lateIncident.count({ where }),
    db.lateIncident.findMany({ where, orderBy: [{ workDate: 'desc' }, { employee: { code: 'asc' } }], skip: (f.page - 1) * pageSize, take: pageSize, select: incidentSelect }),
    db.lateIncident.groupBy({ by: ['status'], where: { ...where, status: undefined }, _count: true }),
  ])
  return {
    total,
    page: f.page,
    pageSize,
    rows: rows.map((r) => ({ ...r, workDateKey: dateKeyOfDbDate(r.workDate) })),
    counts: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Partial<Record<LateStatus, number>>,
  }
}
