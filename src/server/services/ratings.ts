import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasRole, type Actor } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { notify, usersOfEmployees } from '@/server/notify'
import { explainSuggestion, isValidRating, suggestGrade, type Grade, type RatingFacts } from '@/server/rules/rating'
import { COUNTS_TOWARD_THRESHOLD } from '@/server/rules/late-status'
import { getRulesAt } from './rules'
import { approverResolver } from './attendance-engine'
import { addMonthsKey, dateKeyOfDbDate, dbDate, fmtDateKey, fmtMonth, monthRange, todayKey, type DateKey } from '@/lib/time'

/** yyyy-mm → ngày đầu tháng. */
const firstDay = (ym: string) => `${ym}-01` as DateKey
const ymOfDb = (d: Date) => dateKeyOfDbDate(d).slice(0, 7)
const WORK_TYPES = ['WORKDAY', 'HALF_LEAVE', 'TRIP', 'MAKEUP'] as const

type Reasons = RatingFacts & { workDays: number; rules: string[]; text: string }

/** Số liệu công tháng cho gợi ý (Backend Schema 6.7): lượt tính ngưỡng, ngày vắng không phép, mức cảnh báo, ngày công. */
async function factsOf(employeeIds: string[], ym: string): Promise<Map<string, RatingFacts & { workDays: number }>> {
  const { from, to } = monthRange(ym)
  const range = { gte: dbDate(from), lte: dbDate(to) }
  const [late, absent, work, warn] = await Promise.all([
    db.lateIncident.groupBy({ by: ['employeeId'], where: { employeeId: { in: employeeIds }, workDate: range, status: { in: [...COUNTS_TOWARD_THRESHOLD] } }, _count: true }),
    db.attendanceDay.groupBy({ by: ['employeeId'], where: { employeeId: { in: employeeIds }, workDate: range, isAbsent: true }, _count: true }),
    db.attendanceDay.groupBy({ by: ['employeeId'], where: { employeeId: { in: employeeIds }, workDate: range, isAbsent: false, dayType: { in: [...WORK_TYPES] } }, _count: true }),
    db.lateWarning.groupBy({ by: ['employeeId'], where: { employeeId: { in: employeeIds }, month: dbDate(from) }, _max: { level: true } }),
  ])
  const m = (rows: { employeeId: string; _count: number }[]) => new Map(rows.map((r) => [r.employeeId, r._count]))
  const [l, a, w] = [m(late), m(absent), m(work)]
  const wl = new Map(warn.map((r) => [r.employeeId, r._max.level ?? 0]))
  return new Map(employeeIds.map((id) => [id, { lateCounted: l.get(id) ?? 0, absentDays: a.get(id) ?? 0, warningLevel: wl.get(id) ?? 0, workDays: w.get(id) ?? 0 }]))
}

function suggestionOf(f: RatingFacts & { workDays: number }, rating: Awaited<ReturnType<typeof getRulesAt>>['rating']): { grade: Grade; reasons: Reasons } {
  const s = suggestGrade(f, rating)
  return { grade: s.grade, reasons: { ...f, rules: s.reasons, text: explainSuggestion(s.grade, f) } }
}

// ───────────── Mở kỳ / nhắc hạn (job) ─────────────

/**
 * Job open-rating-period (ngày 1, 00:05): mở kỳ tháng `ym` (mặc định tháng trước) cho nhân viên ACTIVE có
 * hire_date ≤ cuối tháng; người xếp loại = quản lý trực tiếp (trưởng bộ phận do cấp trên/LEADER xếp). Idempotent.
 */
export async function openRatingPeriod(ym: string = addMonthsKey(todayKey(), -1).slice(0, 7)) {
  const { to } = monthRange(ym)
  const rules = await getRulesAt(to)
  const dueOn = `${addMonthsKey(firstDay(ym), 1).slice(0, 7)}-${String(rules.rating.dueDayOfMonth).padStart(2, '0')}` as DateKey
  const existing = await db.ratingPeriod.findUnique({ where: { month: dbDate(firstDay(ym)) } })
  if (existing) return { periodId: existing.id, created: 0, skipped: [] as string[], mails: 0 }
  const emps = await db.employee.findMany({ where: { status: 'ACTIVE', hireDate: { lte: dbDate(to) } }, select: { id: true, fullName: true, orgUnitId: true, orgUnit: { select: { path: true } } } })
  const approverOf = await approverResolver(rules)
  const facts = await factsOf(emps.map((e) => e.id), ym)
  const skipped: string[] = []
  const rows = emps.flatMap((e) => {
    const rater = approverOf(e.id, e.orgUnit.path)
    if (!rater || rater === e.id) {
      skipped.push(e.fullName)
      return []
    }
    const s = suggestionOf(facts.get(e.id)!, rules.rating)
    return [{ employeeId: e.id, orgUnitId: e.orgUnitId, raterEmployeeId: rater, suggestedGrade: s.grade, suggestionReasons: s.reasons }]
  })
  const period = await db.$transaction(async (tx) => {
    const p = await tx.ratingPeriod.create({ data: { month: dbDate(firstDay(ym)), dueOn: dbDate(dueOn) } })
    await tx.monthlyRating.createMany({ data: rows.map((r) => ({ ...r, periodId: p.id })) })
    await audit(null, 'rating.open', { type: 'rating_period', id: p.id }, { after: { month: ym, employees: rows.length, skipped }, tx })
    return p
  })
  // Mail mở kỳ cho từng người xếp loại
  const perRater = new Map<string, number>()
  for (const r of rows) perRater.set(r.raterEmployeeId, (perRater.get(r.raterEmployeeId) ?? 0) + 1)
  const users = await usersOfEmployees([...perRater.keys()])
  let mails = 0
  for (const u of users) {
    const link = `/ratings/${ym}`
    await notify([u.id], { type: 'rating.open', title: `Mở kỳ xếp loại tháng ${fmtMonth(ym)} — hạn ${fmtDateKey(dueOn)}`, body: `${perRater.get(u.employeeId!)} người cần xếp loại.`, link })
    const id = await enqueueEmail({
      template: 'rating-period-open',
      to: u.email,
      dedupeKey: `rating-open:${ym}:${u.employeeId}`,
      data: { ho_ten: u.name, thang: fmtMonth(ym), so_nguoi: String(perRater.get(u.employeeId!)), han: fmtDateKey(dueOn), link: appUrl(link) },
    })
    if (id) mails++
  }
  return { periodId: period.id, created: rows.length, skipped, mails }
}

/** Người xếp loại còn dòng chưa xếp hoặc chưa nộp. */
async function pendingRaters(periodId: string) {
  const [rows, subs] = await Promise.all([
    db.monthlyRating.groupBy({ by: ['raterEmployeeId'], where: { periodId }, _count: true }),
    db.ratingSubmission.findMany({ where: { periodId }, select: { raterEmployeeId: true } }),
  ])
  const unrated = await db.monthlyRating.groupBy({ by: ['raterEmployeeId'], where: { periodId, grade: null }, _count: true })
  const submitted = new Set(subs.map((s) => s.raterEmployeeId))
  const un = new Map(unrated.map((u) => [u.raterEmployeeId, u._count]))
  return rows.filter((r) => !submitted.has(r.raterEmployeeId)).map((r) => ({ raterEmployeeId: r.raterEmployeeId, total: r._count, unrated: un.get(r.raterEmployeeId) ?? 0 }))
}

async function sendReminders(period: { id: string; month: Date; dueOn: Date }, dedupeSuffix: string) {
  const ym = ymOfDb(period.month)
  const pend = await pendingRaters(period.id)
  const users = new Map((await usersOfEmployees(pend.map((p) => p.raterEmployeeId))).map((u) => [u.employeeId, u]))
  let n = 0
  for (const p of pend) {
    const u = users.get(p.raterEmployeeId)
    if (!u) continue
    const link = `/ratings/${ym}`
    const left = p.unrated || p.total
    await notify([u.id], { type: 'rating.reminder', title: `Nhắc nộp xếp loại tháng ${fmtMonth(ym)} — hạn ${fmtDateKey(dateKeyOfDbDate(period.dueOn))}`, body: `Còn ${left} người.`, link })
    const id = await enqueueEmail({
      template: 'rating-reminder',
      to: u.email,
      dedupeKey: `rating-remind:${ym}:${p.raterEmployeeId}:${dedupeSuffix}`,
      data: { ho_ten: u.name, thang: fmtMonth(ym), con_lai: String(left), han: fmtDateKey(dateKeyOfDbDate(period.dueOn)), link: appUrl(link) },
    })
    if (id) n++
  }
  return n
}

/** Job rating-reminders (chạy mỗi sáng): vào các ngày nhắc trong Quy tắc (mặc định 3 và 5) nhắc người xếp loại chưa nộp của các kỳ đang mở. */
export async function ratingReminders(today: DateKey = todayKey()) {
  const { reminderDays } = (await getRulesAt(today)).rating
  if (!reminderDays.includes(Number(today.slice(8, 10)))) return 0
  const periods = await db.ratingPeriod.findMany({ where: { status: 'OPEN' } })
  let n = 0
  for (const p of periods) n += await sendReminders(p, today)
  return n
}

/** HR “Nhắc bộ phận chưa nộp” — gửi ngay. */
export async function remindRaters(actor: Actor, ym: string) {
  assertRole(actor, 'HR')
  const p = await periodOf(ym)
  if (p.status !== 'OPEN') throw new BusinessError('Kỳ đã chốt.')
  const n = await sendReminders(p, `manual-${Date.now()}`)
  await audit(actor, 'rating.remind', { type: 'rating_period', id: p.id }, { after: { mails: n } })
  return { mails: n }
}

/** Lượt trễ đổi trạng thái lúc kỳ còn OPEN → tính lại gợi ý (không đổi xếp loại đã chọn). */
export async function recomputeSuggestions(changes: { employeeId: string; workDate: DateKey }[]) {
  const byMonth = new Map<string, Set<string>>()
  for (const c of changes) {
    const ym = c.workDate.slice(0, 7)
    if (!byMonth.has(ym)) byMonth.set(ym, new Set())
    byMonth.get(ym)!.add(c.employeeId)
  }
  for (const [ym, ids] of byMonth) {
    const period = await db.ratingPeriod.findUnique({ where: { month: dbDate(firstDay(ym)) }, select: { id: true, status: true } })
    if (!period || period.status !== 'OPEN') continue
    const rows = await db.monthlyRating.findMany({ where: { periodId: period.id, employeeId: { in: [...ids] } } })
    if (!rows.length) continue
    const rules = await getRulesAt(monthRange(ym).to)
    const facts = await factsOf(rows.map((r) => r.employeeId), ym)
    for (const r of rows) {
      const s = suggestionOf(facts.get(r.employeeId)!, rules.rating)
      if (s.grade === r.suggestedGrade && JSON.stringify(s.reasons) === JSON.stringify(r.suggestionReasons)) continue
      // Xếp loại đã chọn (không nhận xét) trùng gợi ý cũ mà nay khác gợi ý mới → ràng buộc CSDL đòi nhận xét:
      // giữ nguyên xếp loại, ghi chú hệ thống để người xếp loại xem lại.
      const needNote = r.grade && !r.comment?.trim() && (r.grade === 'C' || r.grade !== s.grade)
      await db.monthlyRating.updateMany({
        where: { id: r.id },
        data: {
          suggestedGrade: s.grade,
          suggestionReasons: s.reasons,
          ...(needNote ? { comment: `[Hệ thống] Gợi ý đổi từ ${r.suggestedGrade} sang ${s.grade} do dữ liệu công thay đổi — vui lòng xem lại.` } : {}),
        },
      })
    }
  }
}

// ───────────── Đọc ─────────────

async function periodOf(ym: string) {
  const p = await db.ratingPeriod.findUnique({ where: { month: dbDate(firstDay(ym)) } })
  if (!p) throw new NotFoundError(`Chưa có kỳ xếp loại tháng ${fmtMonth(ym)}.`)
  return p
}

const periodState = (p: { status: string; dueOn: Date }) => (p.status === 'OPEN' && dateKeyOfDbDate(p.dueOn) < todayKey() ? 'OVERDUE' : p.status)

/** Danh sách kỳ (/ratings): người xếp loại thấy tiến độ của mình; HR/LEADER thấy toàn đơn vị. */
export async function listPeriods(actor: Actor) {
  if (!hasRole(actor, 'HR', 'LEADER', 'MANAGER')) throw new ForbiddenError()
  const periods = await db.ratingPeriod.findMany({ orderBy: { month: 'desc' }, take: 24 })
  const me = actor.employeeId
  const all = hasRole(actor, 'HR', 'LEADER')
  const ids = periods.map((p) => p.id)
  const [total, rated, mine, mineRated, subs] = await Promise.all([
    db.monthlyRating.groupBy({ by: ['periodId'], where: { periodId: { in: ids } }, _count: true }),
    db.monthlyRating.groupBy({ by: ['periodId'], where: { periodId: { in: ids }, grade: { not: null } }, _count: true }),
    me ? db.monthlyRating.groupBy({ by: ['periodId'], where: { periodId: { in: ids }, raterEmployeeId: me }, _count: true }) : [],
    me ? db.monthlyRating.groupBy({ by: ['periodId'], where: { periodId: { in: ids }, raterEmployeeId: me, grade: { not: null } }, _count: true }) : [],
    me ? db.ratingSubmission.findMany({ where: { periodId: { in: ids }, raterEmployeeId: me } }) : [],
  ])
  const g = (rows: { periodId: string; _count: number }[]) => new Map(rows.map((r) => [r.periodId, r._count]))
  const [t, r, m, mr] = [g(total), g(rated), g(mine), g(mineRated)]
  const sub = new Set(subs.map((s) => s.periodId))
  return periods
    .map((p) => ({
      id: p.id,
      month: ymOfDb(p.month),
      status: periodState(p),
      dueOn: dateKeyOfDbDate(p.dueOn),
      closedAt: p.closedAt,
      total: all ? (t.get(p.id) ?? 0) : (m.get(p.id) ?? 0),
      rated: all ? (r.get(p.id) ?? 0) : (mr.get(p.id) ?? 0),
      mine: m.get(p.id) ?? 0,
      submitted: sub.has(p.id),
    }))
    .filter((p) => all || p.mine > 0)
}

/**
 * Bảng xếp loại tháng: người xếp loại thấy dòng mình xếp (sửa được khi kỳ mở); LEADER xem thêm toàn bộ;
 * HR xem toàn bộ, nhóm theo người xếp loại (bộ phận), có trạng thái nộp.
 */
export async function ratingBoard(actor: Actor, ym: string) {
  if (!hasRole(actor, 'HR', 'LEADER', 'MANAGER')) throw new ForbiddenError()
  const p = await periodOf(ym)
  const me = actor.employeeId
  const seeAll = hasRole(actor, 'HR', 'LEADER')
  const rows = await db.monthlyRating.findMany({
    where: { periodId: p.id, ...(seeAll ? {} : { raterEmployeeId: me ?? '00000000-0000-0000-0000-000000000000' }) },
    orderBy: [{ orgUnit: { path: 'asc' } }, { employee: { code: 'asc' } }],
    select: {
      id: true,
      grade: true,
      comment: true,
      suggestedGrade: true,
      suggestionReasons: true,
      ratedAt: true,
      raterEmployeeId: true,
      employee: { select: { id: true, code: true, fullName: true, position: true } },
      orgUnit: { select: { name: true } },
      rater: { select: { id: true, fullName: true } },
    },
  })
  if (!seeAll && !rows.length) throw new ForbiddenError()
  const [subs, closer] = await Promise.all([
    db.ratingSubmission.findMany({ where: { periodId: p.id }, select: { raterEmployeeId: true, submittedAt: true } }),
    p.closedBy ? db.user.findUnique({ where: { id: p.closedBy }, select: { name: true } }) : null,
  ])
  const subAt = new Map(subs.map((s) => [s.raterEmployeeId, s.submittedAt]))
  const rules = await getRulesAt(monthRange(ym).to)
  const open = p.status === 'OPEN'
  const list = rows.map((r) => {
    const reasons = r.suggestionReasons as unknown as Reasons
    return {
      id: r.id,
      employee: r.employee,
      unit: r.orgUnit.name,
      rater: r.rater,
      grade: r.grade,
      comment: r.comment ?? '',
      suggested: r.suggestedGrade,
      reasons,
      canEdit: open && r.raterEmployeeId === me,
      valid: isValidRating(r.grade, r.suggestedGrade, r.comment),
    }
  })
  // Nhóm theo người xếp loại (mỗi trưởng bộ phận một nhóm)
  const groups = new Map<string, { rater: { id: string; fullName: string }; units: Set<string>; rows: typeof list; submittedAt: Date | null }>()
  for (const r of list) {
    if (!groups.has(r.rater.id)) groups.set(r.rater.id, { rater: r.rater, units: new Set(), rows: [], submittedAt: subAt.get(r.rater.id) ?? null })
    const g = groups.get(r.rater.id)!
    g.units.add(r.unit)
    g.rows.push(r)
  }
  const count = (rs: typeof list) => ({ A: rs.filter((r) => r.grade === 'A').length, B: rs.filter((r) => r.grade === 'B').length, C: rs.filter((r) => r.grade === 'C').length, total: rs.length })
  const groupList = [...groups.values()]
    .map((g) => ({ rater: g.rater, units: [...g.units], rows: g.rows, submittedAt: g.submittedAt, isMine: g.rater.id === me, stats: count(g.rows), allValid: g.rows.every((r) => r.valid) }))
    .sort((a, b) => Number(b.isMine) - Number(a.isMine) || a.units[0]!.localeCompare(b.units[0]!, 'vi'))
  return {
    period: { id: p.id, month: ym, status: periodState(p), rawStatus: p.status, dueOn: dateKeyOfDbDate(p.dueOn), closedAt: p.closedAt, closedBy: closer?.name ?? null, closeNote: p.closeNote },
    groups: groupList,
    stats: count(list),
    maxShareA: rules.rating.maxShareA,
    isHr: hasRole(actor, 'HR'),
    allSubmitted: groupList.every((g) => g.submittedAt),
  }
}

// ───────────── Người xếp loại ─────────────

async function assertOpenRow(actor: Actor, id: string) {
  const r = await db.monthlyRating.findUnique({ where: { id }, select: { id: true, raterEmployeeId: true, suggestedGrade: true, grade: true, period: { select: { status: true } } } })
  if (!r) throw new NotFoundError()
  if (r.raterEmployeeId !== actor.employeeId) throw new ForbiddenError()
  if (r.period.status !== 'OPEN') throw new BusinessError('Kỳ đã chốt.')
  return r
}

/** Lưu xếp loại một dòng (lưu tự động). C hoặc khác gợi ý → bắt buộc nhận xét (FR-5.2, 5.3). */
export async function setRating(actor: Actor, input: { id: string; grade: Grade; comment?: string | null }) {
  const r = await assertOpenRow(actor, input.id)
  const comment = input.comment?.trim() || null
  if (!isValidRating(input.grade, r.suggestedGrade, comment))
    throw new BusinessError(input.grade === 'C' ? 'Loại C bắt buộc ghi nhận xét.' : 'Xếp khác gợi ý phải ghi lý do.', { comment: 'Nhập nhận xét.' })
  await db.monthlyRating.updateMany({ where: { id: r.id }, data: { grade: input.grade, comment, ratedBy: actor.userId, ratedAt: new Date() } })
  await audit(actor, 'rating.set', { type: 'monthly_rating', id: r.id }, { before: { grade: r.grade }, after: { grade: input.grade, comment } })
  return { id: r.id, grade: input.grade }
}

/** “Áp gợi ý cho các dòng chưa xếp”: A/B áp ngay; gợi ý C cần nhận xét nên để người xếp loại tự chọn. */
export async function applySuggestions(actor: Actor, ym: string) {
  const p = await periodOf(ym)
  if (p.status !== 'OPEN') throw new BusinessError('Kỳ đã chốt.')
  if (!actor.employeeId) throw new ForbiddenError()
  const where = { periodId: p.id, raterEmployeeId: actor.employeeId, grade: null }
  const rows = await db.monthlyRating.findMany({ where, select: { id: true, suggestedGrade: true } })
  const now = new Date()
  let applied = 0
  for (const g of ['A', 'B'] as const) {
    const ids = rows.filter((r) => r.suggestedGrade === g).map((r) => r.id)
    if (!ids.length) continue
    const n = await db.monthlyRating.updateMany({ where: { id: { in: ids }, grade: null }, data: { grade: g, ratedBy: actor.userId, ratedAt: now } })
    applied += n.count
  }
  await audit(actor, 'rating.apply_suggestions', { type: 'rating_period', id: p.id }, { after: { applied } })
  return { applied, needComment: rows.filter((r) => r.suggestedGrade === 'C').length }
}

/** Nộp xếp loại của bộ phận (FR-5.5): mọi dòng đã có kết quả hợp lệ. Sau khi nộp vẫn sửa được đến khi HR chốt. */
export async function submitRatings(actor: Actor, ym: string) {
  const p = await periodOf(ym)
  if (p.status !== 'OPEN') throw new BusinessError('Kỳ đã chốt.')
  const me = actor.employeeId
  if (!me) throw new ForbiddenError()
  const rows = await db.monthlyRating.findMany({ where: { periodId: p.id, raterEmployeeId: me }, select: { grade: true, suggestedGrade: true, comment: true } })
  if (!rows.length) throw new ForbiddenError()
  const bad = rows.filter((r) => !isValidRating(r.grade, r.suggestedGrade, r.comment)).length
  if (bad) throw new BusinessError(`Còn ${bad} dòng chưa xếp loại hoặc thiếu nhận xét bắt buộc.`)
  await db.ratingSubmission.upsert({ where: { periodId_raterEmployeeId: { periodId: p.id, raterEmployeeId: me } }, create: { periodId: p.id, raterEmployeeId: me }, update: { submittedAt: new Date() } })
  await audit(actor, 'rating.submit', { type: 'rating_period', id: p.id }, { after: { count: rows.length } })
  return { count: rows.length }
}

// ───────────── HR ─────────────

/**
 * Chốt kỳ (App Flow 6): cần mọi bộ phận đã nộp, hoặc “Chốt dù còn thiếu” (bắt buộc lý do) — dòng chưa xếp
 * nhận kết quả gợi ý. Sau khi chốt: trigger CSDL khóa mọi sửa đổi; gửi mail kết quả cho nhân viên.
 */
export async function closePeriod(actor: Actor, input: { month: string; force?: boolean; note?: string | null }) {
  assertRole(actor, 'HR')
  const p = await periodOf(input.month)
  if (p.status !== 'OPEN') throw new BusinessError('Kỳ đã chốt.')
  const pend = await pendingRaters(p.id)
  if (pend.length && !input.force) throw new BusinessError(`Còn ${pend.length} người xếp loại chưa nộp. Dùng “Chốt dù còn thiếu” nếu cần.`)
  if (input.force && !input.note?.trim()) throw new BusinessError('Nhập lý do chốt khi còn bộ phận chưa nộp.', { note: 'Nhập lý do.' })
  const now = new Date()
  const filled = await db.$transaction(async (tx) => {
    // Dòng chưa xếp (hoặc xếp chưa hợp lệ) → kết quả gợi ý; gợi ý C cần nhận xét → dùng lý do gợi ý
    const rows = await tx.monthlyRating.findMany({ where: { periodId: p.id }, select: { id: true, grade: true, suggestedGrade: true, comment: true, suggestionReasons: true } })
    let n = 0
    for (const r of rows) {
      if (isValidRating(r.grade, r.suggestedGrade, r.comment)) continue
      const text = (r.suggestionReasons as unknown as Reasons).text
      await tx.monthlyRating.updateMany({
        where: { id: r.id },
        data: { grade: r.suggestedGrade, comment: r.suggestedGrade === 'C' ? `Chốt theo gợi ý (người xếp loại chưa nộp). ${text}` : r.comment, ratedBy: actor.userId, ratedAt: now },
      })
      n++
    }
    await tx.ratingPeriod.update({ where: { id: p.id }, data: { status: 'CLOSED', closedAt: now, closedBy: actor.userId, closeNote: input.note?.trim() || null } })
    await audit(actor, 'rating.close', { type: 'rating_period', id: p.id }, { after: { force: !!input.force, note: input.note ?? null, filledBySuggestion: n, pendingRaters: pend.length }, tx })
    return n
  })
  // Mail kết quả cho từng nhân viên (FR-5.6)
  const ratings = await db.monthlyRating.findMany({ where: { periodId: p.id }, select: { employeeId: true } })
  const users = await usersOfEmployees(ratings.map((r) => r.employeeId))
  const link = `/me/profile?tab=ratings`
  await notify(users.map((u) => u.id), { type: 'rating.published', title: `Kết quả xếp loại tháng ${fmtMonth(input.month)} đã chốt`, link })
  let mails = 0
  for (const u of users) {
    const id = await enqueueEmail({ template: 'rating-published', to: u.email, dedupeKey: `rating-published:${input.month}:${u.employeeId}:${now.getTime()}`, data: { ho_ten: u.name, thang: fmtMonth(input.month), link: appUrl(link) } })
    if (id) mails++
  }
  return { filled, mails }
}

/** Mở lại kỳ đã chốt — chỉ HR, bắt buộc lý do (FR-5.5). */
export async function reopenPeriod(actor: Actor, input: { month: string; reason: string }) {
  assertRole(actor, 'HR')
  const p = await periodOf(input.month)
  if (p.status !== 'CLOSED') throw new BusinessError('Kỳ đang mở.')
  await db.$transaction(async (tx) => {
    await tx.ratingPeriod.update({ where: { id: p.id }, data: { status: 'OPEN', closedAt: null, closedBy: null } })
    await audit(actor, 'rating.reopen', { type: 'rating_period', id: p.id }, { before: { closedAt: p.closedAt, closeNote: p.closeNote }, after: { reason: input.reason }, tx })
  })
}

/** HR chuyển người xếp loại (người xếp loại nghỉ, đổi quản lý…). */
export async function reassignRater(actor: Actor, input: { month: string; ids: string[]; raterEmployeeId: string }) {
  assertRole(actor, 'HR')
  const p = await periodOf(input.month)
  if (p.status !== 'OPEN') throw new BusinessError('Kỳ đã chốt.')
  const target = await db.employee.findUnique({ where: { id: input.raterEmployeeId }, select: { status: true, fullName: true, user: { select: { isActive: true } } } })
  if (!target || target.status !== 'ACTIVE' || !target.user?.isActive) throw new BusinessError('Người xếp loại mới phải là nhân viên đang làm việc và có tài khoản.')
  const n = await db.monthlyRating.updateMany({ where: { periodId: p.id, id: { in: input.ids }, employeeId: { not: input.raterEmployeeId } }, data: { raterEmployeeId: input.raterEmployeeId } })
  await audit(actor, 'rating.reassign', { type: 'rating_period', id: p.id }, { after: { ids: input.ids, raterEmployeeId: input.raterEmployeeId } })
  return { count: n.count, name: target.fullName }
}

/** Tiến độ kỳ đang mở cho dashboard: của một người xếp loại (MANAGER/LEADER) và toàn đơn vị (HR). */
export async function openPeriodProgress(raterEmployeeId: string | null) {
  const p = await db.ratingPeriod.findFirst({ where: { status: 'OPEN' }, orderBy: { month: 'desc' } })
  if (!p) return null
  const [groups, subs, mine, mineRated, mineSub] = await Promise.all([
    db.monthlyRating.groupBy({ by: ['raterEmployeeId'], where: { periodId: p.id } }),
    db.ratingSubmission.count({ where: { periodId: p.id } }),
    raterEmployeeId ? db.monthlyRating.count({ where: { periodId: p.id, raterEmployeeId } }) : 0,
    raterEmployeeId ? db.monthlyRating.count({ where: { periodId: p.id, raterEmployeeId, grade: { not: null } } }) : 0,
    raterEmployeeId ? db.ratingSubmission.findUnique({ where: { periodId_raterEmployeeId: { periodId: p.id, raterEmployeeId } } }) : null,
  ])
  return {
    month: ymOfDb(p.month),
    status: periodState(p),
    dueOn: dateKeyOfDbDate(p.dueOn),
    raters: groups.length,
    submitted: subs,
    mine: mine ? { total: mine, rated: mineRated, submitted: !!mineSub } : null,
  }
}

// ───────────── Nhân viên ─────────────

/** Xếp loại 12 tháng gần nhất của một nhân viên — chỉ kỳ đã chốt (FR-5.6, 5.7). */
export async function employeeRatings(employeeId: string, months = 12) {
  const rows = await db.monthlyRating.findMany({
    where: { employeeId, period: { status: 'CLOSED' } },
    orderBy: { period: { month: 'desc' } },
    take: months,
    select: { grade: true, comment: true, period: { select: { month: true } } },
  })
  return rows.map((r) => ({ month: ymOfDb(r.period.month), grade: r.grade, comment: r.comment }))
}

/** Dữ liệu xuất Excel bảng xếp loại (HR, LEADER). */
export async function ratingExportRows(actor: Actor, ym: string) {
  if (!hasRole(actor, 'HR', 'LEADER')) throw new ForbiddenError()
  const p = await periodOf(ym)
  const rows = await db.monthlyRating.findMany({
    where: { periodId: p.id },
    orderBy: [{ orgUnit: { path: 'asc' } }, { employee: { code: 'asc' } }],
    select: { grade: true, comment: true, suggestedGrade: true, suggestionReasons: true, employee: { select: { code: true, fullName: true, position: true } }, orgUnit: { select: { name: true } }, rater: { select: { fullName: true } } },
  })
  return { period: p, rows }
}
