import { db, type Tx } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, hasRole, isInManagedScope, type Actor } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { notify, usersOfEmployees } from '@/server/notify'
import { assertOwnUpload, fileMeta } from '@/server/services/files'
import { reconcileSession, requestOutcome, validateMakeupPlan, type ShiftWindow } from '@/server/rules/makeup'
import { isWorkingDay } from '@/server/rules/working-days'
import { getRulesAt } from './rules'
import { loadHolidayMap, loadShifts, recomputeAttendance, resolveApproverFor, shiftResolver } from './attendance-engine'
import { lateStatusChanged } from './late'
import { MAKEUP_EXTRA_KIND, type MakeupDecisionInput, type MakeupInput, type ShortfallInput } from '@/lib/schemas/makeup'
import { addDaysKey, dateKeyOf, dateKeyOfDbDate, dbDate, fmtDateKey, fmtWeekdayDate, hhmmOfMinutes, instantAt, minuteOfDayVN, monthRange, todayKey, type DateKey } from '@/lib/time'

/** Trạng thái lượt trễ được đưa vào công bù (“chưa được chấp nhận”). */
const MAKEUP_ELIGIBLE = ['PENDING', 'SUBMITTED', 'REJECTED', 'EXPIRED'] as const
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + m
}

// ───────────── Đọc ─────────────

/** Lượt trễ của tôi có thể đưa vào công bù: chưa được chấp nhận, trong `withinDays` ngày, chưa thuộc đăng ký khác. */
export async function eligibleLates(employeeId: string, includeRequestId?: string) {
  const rules = await getRulesAt()
  const since = addDaysKey(todayKey(), -rules.makeup.withinDays)
  const rows = await db.lateIncident.findMany({
    where: {
      employeeId,
      OR: [
        { workDate: { gte: dbDate(since) }, status: { in: [...MAKEUP_ELIGIBLE] }, makeupTargets: { none: {} } },
        ...(includeRequestId ? [{ makeupTargets: { some: { makeupRequestId: includeRequestId } } }] : []),
      ],
    },
    orderBy: { workDate: 'asc' },
    select: { id: true, workDate: true, minutesLate: true, status: true },
  })
  return rows.map((r) => ({ id: r.id, workDateKey: dateKeyOfDbDate(r.workDate), minutesLate: r.minutesLate, status: r.status }))
}

const detailSelect = {
  id: true,
  employeeId: true,
  approverEmployeeId: true,
  status: true,
  requiredMinutes: true,
  plannedMinutes: true,
  workDescription: true,
  planFileId: true,
  decisionNote: true,
  decidedBy: true,
  decidedAt: true,
  createdAt: true,
  updatedAt: true,
  employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } },
  approver: { select: { id: true, fullName: true } },
  targets: { orderBy: { targetDate: 'asc' as const }, select: { id: true, lateIncidentId: true, targetDate: true, minutes: true, kind: true, lateIncident: { select: { status: true } } } },
  sessions: { orderBy: { startAt: 'asc' as const }, select: { id: true, workDate: true, startAt: true, endAt: true, plannedMinutes: true, actualMinutes: true, reconciledAt: true } },
} as const

async function canSeeMakeup(actor: Actor, r: { employeeId: string; approverEmployeeId: string }) {
  if (actor.employeeId && (r.employeeId === actor.employeeId || r.approverEmployeeId === actor.employeeId)) return true
  if (hasRole(actor, 'HR', 'LEADER')) return true
  return isInManagedScope(actor, r.employeeId)
}

/** Chi tiết đăng ký (chủ đăng ký, người duyệt, HR/LEADER, quản lý trong phạm vi). */
export async function getMakeup(actor: Actor, id: string) {
  const r = await db.makeupRequest.findUnique({ where: { id }, select: detailSelect })
  if (!r) throw new NotFoundError('Không tìm thấy đăng ký công bù.')
  if (!(await canSeeMakeup(actor, r))) throw new ForbiddenError()
  const me = actor.employeeId
  const isOwner = r.employeeId === me
  const isApprover = r.approverEmployeeId === me && !isOwner
  const firstDate = r.targets[0] ? dateKeyOfDbDate(r.targets[0].targetDate) : r.sessions[0] ? dateKeyOfDbDate(r.sessions[0].workDate) : todayKey()
  const { from, to } = monthRange(firstDate.slice(0, 7))
  const [planFile, decider, month] = await Promise.all([
    fileMeta(actor, r.planFileId),
    r.decidedBy ? db.user.findUnique({ where: { id: r.decidedBy }, select: { name: true } }) : null,
    db.lateIncident.findMany({
      where: { employeeId: r.employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) } },
      orderBy: { workDate: 'asc' },
      select: { id: true, workDate: true, minutesLate: true, status: true },
    }),
  ])
  return {
    ...r,
    targets: r.targets.map((t) => ({ ...t, dateKey: dateKeyOfDbDate(t.targetDate), kindLabel: t.kind === 'LATE' ? 'Đi trễ' : MAKEUP_EXTRA_KIND[t.kind as keyof typeof MAKEUP_EXTRA_KIND] })),
    sessions: r.sessions.map((s) => ({ ...s, dateKey: dateKeyOfDbDate(s.workDate), start: hhmmOfMinutes(minuteOfDayVN(s.startAt)), end: hhmmOfMinutes(minuteOfDayVN(s.endAt)) })),
    actualTotal: r.sessions.reduce((a, s) => a + (s.actualMinutes ?? 0), 0),
    planFile,
    deciderName: decider?.name ?? null,
    month: month.map((m) => ({ ...m, workDateKey: dateKeyOfDbDate(m.workDate) })),
    isOwner,
    canEdit: isOwner && r.status === 'NEEDS_INFO',
    canCancel: isOwner && (r.status === 'PENDING' || r.status === 'NEEDS_INFO'),
    canDecide: isApprover && r.status === 'PENDING',
    canConfirm: isApprover && r.status === 'SHORTFALL',
  }
}

export async function listMyMakeups(actor: Actor) {
  if (!actor.employeeId) return []
  const rows = await db.makeupRequest.findMany({
    where: { employeeId: actor.employeeId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      requiredMinutes: true,
      plannedMinutes: true,
      createdAt: true,
      decisionNote: true,
      targets: { select: { targetDate: true }, orderBy: { targetDate: 'asc' } },
      sessions: { select: { workDate: true, actualMinutes: true }, orderBy: { workDate: 'asc' } },
    },
  })
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    requiredMinutes: r.requiredMinutes,
    plannedMinutes: r.plannedMinutes,
    actualMinutes: r.sessions.some((s) => s.actualMinutes != null) ? r.sessions.reduce((a, s) => a + (s.actualMinutes ?? 0), 0) : null,
    createdAt: r.createdAt,
    decisionNote: r.decisionNote,
    targetDates: r.targets.map((t) => dateKeyOfDbDate(t.targetDate)),
    sessionDates: r.sessions.map((s) => dateKeyOfDbDate(s.workDate)),
  }))
}

/** Dữ liệu form tạo/sửa: lượt trễ chọn được + giá trị hiện tại khi sửa. */
export async function makeupFormData(actor: Actor, id?: string) {
  if (!actor.employeeId) throw new ForbiddenError()
  const rules = await getRulesAt()
  let current: Awaited<ReturnType<typeof getMakeup>> | null = null
  if (id) {
    current = await getMakeup(actor, id)
    if (!current.canEdit) throw new BusinessError('Đăng ký này không còn sửa được.')
  }
  return { lates: await eligibleLates(actor.employeeId, id), withinDays: rules.makeup.withinDays, maxFileMb: rules.makeup.maxFileMb, today: todayKey(), current }
}

// ───────────── Kiểm tra kế hoạch ─────────────

type Plan = {
  employeeId: string
  lateTargets: { id: string; date: DateKey; minutes: number }[]
  extras: MakeupInput['extras']
  sessions: { date: DateKey; startMin: number; endMin: number; startAt: Date; endAt: Date }[]
  requiredMinutes: number
  plannedMinutes: number
}

/** Kiểm tra toàn bộ đăng ký (FR-7.1, 7.2): lượt trễ hợp lệ, buổi bù trong hạn, không trùng ca thường, không trùng buổi khác, đủ phút. */
async function buildPlan(actor: Actor, input: MakeupInput, editingId?: string): Promise<Plan> {
  const me = actor.employeeId
  if (!me) throw new ForbiddenError()
  const rules = await getRulesAt()
  const today = todayKey()
  const fieldErrors: Record<string, string> = {}

  const eligible = new Map((await eligibleLates(me, editingId)).map((l) => [l.id, l]))
  const ids = [...new Set(input.lateIds)]
  for (const lid of ids) if (!eligible.has(lid)) throw new BusinessError('Có lượt trễ không còn đăng ký bù được (đã được duyệt, đã hủy hoặc đã thuộc đăng ký khác). Vui lòng tải lại trang.')
  const lateTargets = ids.map((lid) => {
    const l = eligible.get(lid)!
    return { id: lid, date: l.workDateKey, minutes: l.minutesLate }
  })
  const since = addDaysKey(today, -rules.makeup.withinDays)
  input.extras.forEach((x, i) => {
    if (x.date > today) fieldErrors[`extras.${i}.date`] = 'Không chọn ngày trong tương lai.'
    else if (x.date < since) fieldErrors[`extras.${i}.date`] = `Chỉ bù cho ngày trong vòng ${rules.makeup.withinDays} ngày.`
  })
  const seen = new Set(lateTargets.map((t) => t.date))
  input.extras.forEach((x, i) => {
    if (x.kind === 'ABSENT' && seen.has(x.date)) fieldErrors[`extras.${i}.date`] = 'Ngày này đã có trong danh sách cần bù.'
    if (x.kind === 'ABSENT') seen.add(x.date)
  })

  const emp = await db.employee.findUniqueOrThrow({ where: { id: me }, select: { orgUnit: { select: { path: true } } } })
  const sessionDates = input.sessions.map((s) => s.date).sort()
  const [shifts, holidays, resolve] = await Promise.all([
    loadShifts(),
    loadHolidayMap(sessionDates[0] ?? today, sessionDates.at(-1) ?? today),
    shiftResolver([{ id: me, orgUnitPath: emp.orgUnit.path }], rules.defaultShiftId),
  ])
  const regularShiftOn = (date: DateKey): ShiftWindow => {
    const sh = shifts.get(resolve(me, date))
    if (!sh || !isWorkingDay(date, sh.weekdays, holidays)) return null
    return { startMin: sh.startMin, endMin: sh.endMin }
  }
  const sessions = input.sessions.map((s) => ({ date: s.date, startMin: toMin(s.start), endMin: toMin(s.end) }))
  const v = validateMakeupPlan({
    targets: [...lateTargets.map((t) => ({ date: t.date, minutes: t.minutes })), ...input.extras.map((x) => ({ date: x.date, minutes: x.minutes }))],
    sessions,
    withinDays: rules.makeup.withinDays,
    today,
    regularShiftOn,
  })
  v.sessionErrors.forEach((e, i) => {
    if (e) fieldErrors[`sessions.${i}`] = e
  })
  const withInstants = sessions.map((s) => ({ ...s, startAt: instantAt(s.date, s.startMin), endAt: instantAt(s.date, s.endMin) }))
  // Trùng buổi bù của đăng ký khác (exclusion constraint trong CSDL — báo trước cho thân thiện)
  for (const [i, s] of withInstants.entries()) {
    if (fieldErrors[`sessions.${i}`]) continue
    const clash = await db.makeupSession.findFirst({
      where: { employeeId: me, startAt: { lt: s.endAt }, endAt: { gt: s.startAt }, ...(editingId ? { makeupRequestId: { not: editingId } } : {}) },
      select: { startAt: true, endAt: true },
    })
    if (clash) fieldErrors[`sessions.${i}`] = `Trùng buổi bù đã đăng ký ${fmtDateKey(dateKeyOf(clash.startAt))} ${hhmmOfMinutes(minuteOfDayVN(clash.startAt))}–${hhmmOfMinutes(minuteOfDayVN(clash.endAt))}.`
  }
  const general = v.errors.filter((e) => !e.startsWith('Thêm ít nhất'))
  if (input.sessions.length === 0) fieldErrors.sessions = 'Thêm ít nhất một buổi làm bù.'
  if (Object.keys(fieldErrors).length || general.length) {
    throw new BusinessError(general[0] ?? 'Vui lòng kiểm tra lại các trường được đánh dấu.', general.length && v.shortfall ? { ...fieldErrors, sessions: general[0]! } : fieldErrors)
  }
  if (v.requiredMinutes <= 0) throw new BusinessError('Chọn ít nhất một lượt trễ hoặc ngày cần bù.')
  return { employeeId: me, lateTargets, extras: input.extras, sessions: withInstants, requiredMinutes: v.requiredMinutes, plannedMinutes: v.plannedMinutes }
}

/** Lỗi ràng buộc CSDL → thông báo thân thiện (không lộ SQL). */
function friendlyDbError(e: unknown): never {
  const text = `${e instanceof Error ? e.message : ''} ${JSON.stringify(e, Object.getOwnPropertyNames(e ?? {}))}`
  if (/23P01|exclusion/i.test(text)) throw new BusinessError('Buổi làm bù trùng giờ với một buổi bù khác đã đăng ký.', { sessions: 'Buổi làm bù trùng giờ với một buổi bù khác đã đăng ký.' })
  if (/makeup_targets_one_active_per_incident|23505/i.test(text)) throw new BusinessError('Một lượt trễ đã nằm trong đăng ký công bù khác. Vui lòng tải lại trang.')
  throw e
}

// ───────────── Lượt trễ ↔ công bù ─────────────

/** Đưa lượt trễ vào “Chờ làm bù”: lưu trạng thái cũ và dừng đồng hồ hạn giải trình (Backend Schema 6.8). */
async function startMakeup(tx: Tx, employeeId: string, ids: string[], now: Date) {
  if (!ids.length) return
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE late_incidents SET
      status_before_makeup = status,
      paused_remaining = CASE WHEN status = 'PENDING' THEN explanation_due_at - ${now}::timestamptz ELSE NULL END,
      status = 'MAKEUP_PENDING'
    WHERE id = ANY(${ids}::uuid[]) AND employee_id = ${employeeId}::uuid AND status IN ('PENDING','SUBMITTED','REJECTED','EXPIRED')
    RETURNING id`
  if (rows.length !== ids.length) throw new BusinessError('Một số lượt trễ vừa đổi trạng thái. Vui lòng tải lại trang.')
}

/** Trả lượt trễ về trạng thái trước khi đăng ký bù; PENDING mà hết hạn (kể cả phần đã dừng) → EXPIRED. */
async function revertLates(tx: Tx, ids: string[], now: Date) {
  if (!ids.length) return [] as { id: string; employee_id: string; work_date: Date; status: string }[]
  return tx.$queryRaw<{ id: string; employee_id: string; work_date: Date; status: string }[]>`
    UPDATE late_incidents SET
      explanation_due_at = CASE WHEN paused_remaining IS NOT NULL THEN ${now}::timestamptz + paused_remaining ELSE explanation_due_at END,
      status = (CASE
        WHEN coalesce(status_before_makeup::text, 'PENDING') = 'PENDING'
         AND (CASE WHEN paused_remaining IS NOT NULL THEN ${now}::timestamptz + paused_remaining ELSE explanation_due_at END) <= ${now}::timestamptz
        THEN 'EXPIRED'
        ELSE coalesce(status_before_makeup::text, 'PENDING') END)::late_status,
      status_before_makeup = NULL,
      paused_remaining = NULL
    WHERE id = ANY(${ids}::uuid[]) AND status = 'MAKEUP_PENDING'
    RETURNING id, employee_id, work_date, status::text AS status`
}

/** Giải phóng lượt trễ khi đăng ký bị từ chối / không đạt / hủy: xóa makeup_targets (và buổi bù chưa diễn ra). */
async function release(tx: Tx, requestId: string, now: Date, dropSessions: boolean) {
  const targets = await tx.makeupTarget.findMany({ where: { makeupRequestId: requestId }, select: { lateIncidentId: true } })
  await tx.makeupTarget.deleteMany({ where: { makeupRequestId: requestId } })
  if (dropSessions) await tx.makeupSession.deleteMany({ where: { makeupRequestId: requestId } })
  return revertLates(tx, targets.map((t) => t.lateIncidentId).filter((x): x is string => !!x), now)
}

/** Bù đủ: mọi lượt trễ của đăng ký → MADE_UP (không còn tính ngưỡng — FR-7.5). */
async function completeLates(tx: Tx, requestId: string) {
  return tx.$queryRaw<{ id: string; employee_id: string; work_date: Date }[]>`
    UPDATE late_incidents SET status = 'MADE_UP', paused_remaining = NULL
    WHERE status = 'MAKEUP_PENDING' AND id IN (SELECT late_incident_id FROM makeup_targets WHERE makeup_request_id = ${requestId}::uuid AND late_incident_id IS NOT NULL)
    RETURNING id, employee_id, work_date`
}

const changesOf = (rows: { employee_id: string; work_date: Date }[]) => rows.map((r) => ({ employeeId: r.employee_id, workDate: dateKeyOfDbDate(r.work_date) }))

async function writePlan(tx: Tx, requestId: string, plan: Plan) {
  await tx.makeupTarget.createMany({
    data: [
      ...plan.lateTargets.map((t) => ({ makeupRequestId: requestId, lateIncidentId: t.id, targetDate: dbDate(t.date), minutes: t.minutes, kind: 'LATE' })),
      ...plan.extras.map((x) => ({ makeupRequestId: requestId, lateIncidentId: null, targetDate: dbDate(x.date), minutes: x.minutes, kind: x.kind })),
    ],
  })
  await tx.makeupSession.createMany({
    data: plan.sessions.map((s) => ({ makeupRequestId: requestId, employeeId: plan.employeeId, workDate: dbDate(s.date), startAt: s.startAt, endAt: s.endAt })),
  })
}

async function notifyApprover(requestId: string, plan: Plan, approverEmployeeId: string, resubmit: boolean) {
  const [u] = await usersOfEmployees([approverEmployeeId])
  if (!u) return
  const emp = await db.employee.findUniqueOrThrow({ where: { id: plan.employeeId }, select: { fullName: true } })
  const link = `/inbox?type=makeup&id=makeup:${requestId}`
  await notify([u.id], { type: 'makeup.submitted', title: `${emp.fullName} ${resubmit ? 'gửi lại' : 'gửi'} đăng ký công bù ${plan.requiredMinutes} phút`, link })
  await enqueueEmail({
    template: 'makeup-request-submitted',
    to: u.email,
    dedupeKey: `makeup-submitted:${requestId}:${Date.now()}`,
    optional: true,
    data: { ho_ten: u.name, nhan_vien: emp.fullName, so_phut: String(plan.requiredMinutes), so_buoi: String(plan.sessions.length), ngay: fmtWeekdayDate(plan.sessions[0]!.date), link: appUrl(link) },
  })
}

// ───────────── Nhân viên ─────────────

/** Tạo đăng ký công bù (FR-7.1, 7.2). Lượt trễ được chọn chuyển “Chờ làm bù”. */
export async function createMakeupRequest(actor: Actor, input: MakeupInput) {
  const plan = await buildPlan(actor, input)
  await assertOwnUpload(actor, input.planFileId, 'makeup-plan')
  const approver = await resolveApproverFor(plan.employeeId)
  if (!approver) throw new BusinessError('Chưa xác định được quản lý trực tiếp của bạn. Vui lòng liên hệ phòng Nhân sự.')
  const now = new Date()
  let id = ''
  try {
    id = await db.$transaction(async (tx) => {
      const r = await tx.makeupRequest.create({
        data: { employeeId: plan.employeeId, approverEmployeeId: approver, requiredMinutes: plan.requiredMinutes, plannedMinutes: plan.plannedMinutes, workDescription: input.workDescription, planFileId: input.planFileId },
      })
      await writePlan(tx, r.id, plan)
      await startMakeup(tx, plan.employeeId, plan.lateTargets.map((t) => t.id), now)
      await tx.file.update({ where: { id: input.planFileId }, data: { ownerEmployeeId: plan.employeeId } })
      await audit(actor, 'makeup.create', { type: 'makeup_request', id: r.id }, { after: { requiredMinutes: plan.requiredMinutes, plannedMinutes: plan.plannedMinutes, sessions: input.sessions, lateIds: input.lateIds, extras: input.extras }, tx })
      return r.id
    })
  } catch (e) {
    friendlyDbError(e)
  }
  await notifyApprover(id, plan, approver, false)
  return { id }
}

/** Sửa và gửi lại khi quản lý yêu cầu bổ sung (FR-7.3). */
export async function updateMakeupRequest(actor: Actor, input: MakeupInput & { id: string }) {
  const r = await db.makeupRequest.findUnique({ where: { id: input.id }, select: { id: true, employeeId: true, status: true, approverEmployeeId: true, targets: { select: { lateIncidentId: true } } } })
  if (!r) throw new NotFoundError()
  if (r.employeeId !== actor.employeeId) throw new ForbiddenError()
  if (r.status !== 'NEEDS_INFO') throw new BusinessError('Chỉ sửa được khi quản lý yêu cầu bổ sung.')
  const plan = await buildPlan(actor, input, r.id)
  await assertOwnUpload(actor, input.planFileId, 'makeup-plan').catch(async (e) => {
    // Giữ nguyên file cũ thì không cần là file vừa tải
    const same = await db.makeupRequest.count({ where: { id: r.id, planFileId: input.planFileId } })
    if (!same) throw e
  })
  const now = new Date()
  const before = new Set(r.targets.map((t) => t.lateIncidentId).filter((x): x is string => !!x))
  const after = new Set(plan.lateTargets.map((t) => t.id))
  const removed = [...before].filter((x) => !after.has(x))
  const added = [...after].filter((x) => !before.has(x))
  let reverted: Awaited<ReturnType<typeof revertLates>> = []
  try {
    reverted = await db.$transaction(async (tx) => {
      const n = await tx.makeupRequest.updateMany({
        where: { id: r.id, status: 'NEEDS_INFO' },
        data: { status: 'PENDING', requiredMinutes: plan.requiredMinutes, plannedMinutes: plan.plannedMinutes, workDescription: input.workDescription, planFileId: input.planFileId },
      })
      if (!n.count) throw new BusinessError('Đăng ký vừa thay đổi trạng thái. Vui lòng tải lại trang.')
      await tx.makeupTarget.deleteMany({ where: { makeupRequestId: r.id } })
      await tx.makeupSession.deleteMany({ where: { makeupRequestId: r.id } })
      const rev = await revertLates(tx, removed, now)
      await writePlan(tx, r.id, plan)
      await startMakeup(tx, plan.employeeId, added, now)
      await tx.file.update({ where: { id: input.planFileId }, data: { ownerEmployeeId: plan.employeeId } })
      await audit(actor, 'makeup.update', { type: 'makeup_request', id: r.id }, { after: { requiredMinutes: plan.requiredMinutes, sessions: input.sessions, lateIds: input.lateIds, extras: input.extras }, tx })
      return rev
    })
  } catch (e) {
    friendlyDbError(e)
  }
  await lateStatusChanged(changesOf(reverted))
  await notifyApprover(r.id, plan, r.approverEmployeeId, true)
  return { id: r.id }
}

/** Hủy khi chưa được duyệt (FR-7.6). */
export async function cancelMakeupRequest(actor: Actor, id: string) {
  const r = await db.makeupRequest.findUnique({ where: { id }, select: { employeeId: true, status: true } })
  if (!r) throw new NotFoundError()
  if (r.employeeId !== actor.employeeId) throw new ForbiddenError()
  const now = new Date()
  const reverted = await db.$transaction(async (tx) => {
    const n = await tx.makeupRequest.updateMany({ where: { id, status: { in: ['PENDING', 'NEEDS_INFO'] } }, data: { status: 'CANCELLED' } })
    if (!n.count) throw new BusinessError('Chỉ hủy được đăng ký đang chờ duyệt hoặc cần bổ sung.')
    const rev = await release(tx, id, now, true)
    await audit(actor, 'makeup.cancel', { type: 'makeup_request', id }, { before: { status: r.status }, tx })
    return rev
  })
  await lateStatusChanged(changesOf(reverted))
}

// ───────────── Quản lý ─────────────

async function notifyDecision(requestId: string, result: string, note: string | null, withMail = true) {
  const r = await db.makeupRequest.findUniqueOrThrow({ where: { id: requestId }, select: { employeeId: true, employee: { select: { fullName: true } } } })
  const [u] = await usersOfEmployees([r.employeeId])
  if (!u) return
  const link = `/me/makeup/${requestId}`
  await notify([u.id], { type: 'makeup.decision', title: `Đăng ký công bù: ${result}`, body: note, link })
  if (withMail)
    await enqueueEmail({
      template: 'makeup-request-decision',
      to: u.email,
      dedupeKey: `makeup-decision:${requestId}:${Date.now()}`,
      data: { ho_ten: r.employee.fullName, ket_qua: result, ghi_chu: note ? `Ghi chú của quản lý: ${note}` : '', link: appUrl(link) },
    })
}

/** Duyệt / yêu cầu bổ sung / từ chối (FR-7.3). Chống duyệt trùng bằng UPDATE … WHERE status='PENDING'. */
export async function decideMakeup(actor: Actor, input: MakeupDecisionInput) {
  const me = actor.employeeId
  if (!me) throw new ForbiddenError()
  if (input.decision !== 'APPROVE' && !input.note?.trim()) throw new BusinessError('Nhập ghi chú.', { note: 'Nhập ghi chú.' })
  const to = input.decision === 'APPROVE' ? 'APPROVED' : input.decision === 'NEEDS_INFO' ? 'NEEDS_INFO' : 'REJECTED'
  const now = new Date()
  const reverted = await db.$transaction(async (tx) => {
    const n = await tx.makeupRequest.updateMany({
      where: { id: input.id, status: 'PENDING', approverEmployeeId: me, employeeId: { not: me } },
      data: { status: to, decisionNote: input.note ?? null, decidedBy: actor.userId, decidedAt: now },
    })
    if (!n.count) throw new BusinessError('Đăng ký không còn chờ duyệt hoặc bạn không phải người duyệt.')
    const rev = to === 'REJECTED' ? await release(tx, input.id, now, true) : []
    await audit(actor, `makeup.${input.decision.toLowerCase()}`, { type: 'makeup_request', id: input.id }, { after: { note: input.note ?? null }, tx })
    return rev
  })
  await lateStatusChanged(changesOf(reverted))
  // Buổi bù đã qua (duyệt muộn) → tính lại ngày công của ngày đó cho đúng loại ngày “Làm bù”
  if (to === 'APPROVED') {
    const r = await db.makeupRequest.findUniqueOrThrow({ where: { id: input.id }, select: { employeeId: true, sessions: { select: { workDate: true } } } })
    const past = r.sessions.map((s) => dateKeyOfDbDate(s.workDate)).filter((d) => d <= todayKey())
    for (const d of past) await recomputeAttendance([{ employeeId: r.employeeId, from: d, to: d }], { cancelMode: 'pending' })
  }
  const result = { APPROVED: 'đã duyệt', NEEDS_INFO: 'cần bổ sung kế hoạch', REJECTED: 'bị từ chối' }[to]
  await notifyDecision(input.id, result, input.note ?? null)
  const emp = await db.makeupRequest.findUniqueOrThrow({ where: { id: input.id }, select: { employee: { select: { fullName: true } } } })
  return { status: to, name: emp.employee.fullName }
}

/** Bù thiếu: quản lý xác nhận đã bù (COMPLETED) hoặc không xác nhận (FAILED) — FR-7.4. */
export async function confirmShortfall(actor: Actor, input: ShortfallInput) {
  const me = actor.employeeId
  if (!me) throw new ForbiddenError()
  if (input.decision === 'FAILED' && !input.note?.trim()) throw new BusinessError('Nhập ghi chú khi không xác nhận.', { note: 'Nhập ghi chú khi không xác nhận.' })
  const now = new Date()
  const changed = await db.$transaction(async (tx) => {
    const n = await tx.makeupRequest.updateMany({
      where: { id: input.id, status: 'SHORTFALL', approverEmployeeId: me, employeeId: { not: me } },
      data: { status: input.decision, decisionNote: input.note ?? null, decidedBy: actor.userId, decidedAt: now },
    })
    if (!n.count) throw new BusinessError('Đăng ký không còn ở trạng thái bù thiếu hoặc bạn không phải người duyệt.')
    const rows = input.decision === 'COMPLETED' ? await completeLates(tx, input.id) : await release(tx, input.id, now, false)
    await audit(actor, input.decision === 'COMPLETED' ? 'makeup.confirm' : 'makeup.fail', { type: 'makeup_request', id: input.id }, { after: { note: input.note ?? null }, tx })
    return rows
  })
  await lateStatusChanged(changesOf(changed))
  await notifyDecision(input.id, input.decision === 'COMPLETED' ? 'quản lý xác nhận đã bù' : 'không đạt (bù thiếu, quản lý không xác nhận)', input.note ?? null)
  const emp = await db.makeupRequest.findUniqueOrThrow({ where: { id: input.id }, select: { employee: { select: { fullName: true } } } })
  return { status: input.decision, name: emp.employee.fullName }
}

// ───────────── Đối chiếu (Backend Schema 6.8) ─────────────

/**
 * Đối chiếu các buổi bù đã kết thúc của đăng ký APPROVED với dữ liệu chấm công.
 * `where` giới hạn tập buổi (theo lô nhập hoặc buổi quá 2 ngày chưa có dữ liệu). Trả số buổi đã đối chiếu.
 */
async function reconcileWhere(where: { employeeId?: { in: string[] }; workDate?: { gte: Date; lte: Date }; endAt: { lte: Date } }, now: Date) {
  const sessions = await db.makeupSession.findMany({
    where: { ...where, reconciledAt: null, request: { status: 'APPROVED' } },
    select: { id: true, makeupRequestId: true, employeeId: true, startAt: true, endAt: true },
  })
  if (!sessions.length) return 0
  for (const s of sessions) {
    const punches = await db.attendancePunch.findMany({
      where: { employeeId: s.employeeId, punchedAt: { gte: new Date(s.startAt.getTime() - 30 * 60_000), lte: new Date(s.endAt.getTime() + 120 * 60_000) } },
      select: { punchedAt: true },
    })
    const actual = reconcileSession(s, punches.map((p) => p.punchedAt))
    await db.makeupSession.updateMany({ where: { id: s.id, reconciledAt: null }, data: { actualMinutes: actual, reconciledAt: now } })
  }
  for (const requestId of new Set(sessions.map((s) => s.makeupRequestId))) await settleRequest(requestId)
  return sessions.length
}

/** Mọi buổi đã đối chiếu → COMPLETED (lượt trễ MADE_UP) hoặc SHORTFALL (chờ quản lý xác nhận). */
async function settleRequest(requestId: string) {
  const r = await db.makeupRequest.findUniqueOrThrow({
    where: { id: requestId },
    select: { status: true, requiredMinutes: true, employeeId: true, approverEmployeeId: true, employee: { select: { fullName: true } }, sessions: { select: { actualMinutes: true } } },
  })
  if (r.status !== 'APPROVED') return
  const outcome = requestOutcome(r.sessions, r.requiredMinutes)
  if (!outcome) return
  const actual = r.sessions.reduce((a, s) => a + (s.actualMinutes ?? 0), 0)
  const changed = await db.$transaction(async (tx) => {
    const n = await tx.makeupRequest.updateMany({ where: { id: requestId, status: 'APPROVED' }, data: { status: outcome } })
    if (!n.count) return []
    await audit(null, outcome === 'COMPLETED' ? 'makeup.complete' : 'makeup.shortfall', { type: 'makeup_request', id: requestId }, { after: { actualMinutes: actual, requiredMinutes: r.requiredMinutes }, tx })
    return outcome === 'COMPLETED' ? completeLates(tx, requestId) : []
  })
  await lateStatusChanged(changesOf(changed))
  if (outcome === 'COMPLETED') {
    await notifyDecision(requestId, `đã bù đủ (${actual}/${r.requiredMinutes} phút)`, null)
  } else {
    await notifyDecision(requestId, `bù thiếu (${actual}/${r.requiredMinutes} phút), chờ quản lý xác nhận`, null)
    const [m] = await usersOfEmployees([r.approverEmployeeId])
    if (m) await notify([m.id], { type: 'makeup.shortfall', title: `${r.employee.fullName} bù thiếu (${actual}/${r.requiredMinutes} phút) — cần xác nhận`, link: `/inbox?type=makeup&id=makeup:${requestId}` })
  }
}

/** Sau mỗi lô nhập chấm công: đối chiếu buổi bù của nhân viên có trong file, trong khoảng ngày của file. */
export async function reconcileMakeupForImport(employeeIds: string[], from: DateKey, to: DateKey, now: Date = new Date()) {
  if (!employeeIds.length) return 0
  return reconcileWhere({ employeeId: { in: employeeIds }, workDate: { gte: dbDate(from), lte: dbDate(to) }, endAt: { lte: now } }, now)
}

/** daily-alerts: buổi bù đã qua 2 ngày mà chưa có dữ liệu → đối chiếu với dữ liệu hiện có (thường là 0 phút). */
export async function reconcileOverdueMakeup(now: Date = new Date()) {
  return reconcileWhere({ endAt: { lte: new Date(now.getTime() - 2 * 24 * 3600_000) } }, now)
}
