import { beforeAll, describe, expect, it } from 'vitest'
import { db } from '@/server/db'
import { BusinessError, ForbiddenError, loadActor, type Actor } from '@/server/actor'
import { suggestGrade } from '@/server/rules/rating'
import { applySuggestions, closePeriod, employeeRatings, openRatingPeriod, ratingBoard, ratingReminders, recomputeSuggestions, reopenPeriod, setRating, submitRatings } from './ratings'
import { getRulesAt } from './rules'
import { actorOf, employeeIdOf } from '@/test/actors'
import { addMonthsKey, dbDate, eachDayKey, instantAt, isoWeekday, monthRange, todayKey, type DateKey } from '@/lib/time'

/**
 * Phase 8 — xếp loại tháng (Backend Schema 6.7, App Flow 5–6).
 * Seed test đã mở kỳ tháng trước (đang mở) và chốt kỳ hai tháng trước. Luồng đầy đủ chạy trên một kỳ riêng
 * (2 tháng sau hiện tại — chưa có kỳ, chưa có dữ liệu công), với lượt trễ ghi thẳng cho nv13.
 */
const today = todayKey()
const openYm = addMonthsKey(today, -1).slice(0, 7)
const flowYm = addMonthsKey(today, 2).slice(0, 7) // chưa có kỳ (seed có lịch sử đến 3 tháng trước)
let hr: Actor, leader: Actor, manager: Actor, rater13: Actor
let nv13 = ''

const periodOf = (ym: string) => db.ratingPeriod.findUniqueOrThrow({ where: { month: dbDate(`${ym}-01`) } })
const rowOf = async (ym: string, employeeId: string) => db.monthlyRating.findFirstOrThrow({ where: { period: { month: dbDate(`${ym}-01`) }, employeeId } })

/** Ngày làm việc (Thứ 2–Thứ 6) trong tháng ym. */
function workDays(ym: string): DateKey[] {
  const { from, to } = monthRange(ym)
  return eachDayKey(from, to).filter((d) => isoWeekday(d) <= 5)
}
async function expiredLates(ym: string, n: number, skip = 0) {
  const days = workDays(ym).slice(skip, skip + n)
  const r = await rowOf(ym, nv13)
  await db.lateIncident.createMany({
    data: days.map((d) => ({ employeeId: nv13, workDate: dbDate(d), shiftStartAt: instantAt(d, 390), firstInAt: instantAt(d, 400), minutesLate: 10, status: 'EXPIRED' as const, explanationDueAt: instantAt(d, 1000), approverEmployeeId: r.raterEmployeeId })),
  })
  return days
}

beforeAll(async () => {
  ;[hr, leader, manager] = (await Promise.all(['hr', 'leader', 'manager'].map(actorOf))) as [Actor, Actor, Actor]
  nv13 = await employeeIdOf('nv13')
})

describe('mở kỳ (job open-rating-period)', () => {
  it('mỗi nhân viên đang làm một dòng; LEADER không bị xếp; trưởng bộ phận do LEADER xếp; idempotent', async () => {
    const p = await periodOf(openYm)
    expect(p.status).toBe('OPEN')
    const rows = await db.monthlyRating.findMany({ where: { periodId: p.id }, select: { employeeId: true, raterEmployeeId: true } })
    const { to } = monthRange(openYm)
    // Đếm theo lúc mở kỳ: file test khác có thể đã cho nhân viên nghỉ việc (employees.int) hoặc tạo nhân viên mới sau đó
    const active = await db.employee.count({ where: { hireDate: { lte: dbDate(to) }, createdAt: { lte: p.createdAt }, OR: [{ status: 'ACTIVE' }, { leftOn: { gte: dbDate(today) } }] } })
    expect(rows.length).toBe(active - 1) // trừ LEADER (không có người xếp)
    expect(new Set(rows.map((r) => r.employeeId)).size).toBe(rows.length)
    expect(rows.some((r) => r.employeeId === leader.employeeId)).toBe(false)
    expect(rows.every((r) => r.raterEmployeeId !== r.employeeId)).toBe(true)
    expect(rows.find((r) => r.employeeId === manager.employeeId)?.raterEmployeeId).toBe(leader.employeeId)
    expect(rows.find((r) => r.employeeId === hr.employeeId)?.raterEmployeeId).toBe(leader.employeeId)
    const again = await openRatingPeriod(openYm)
    expect(again).toMatchObject({ created: 0, mails: 0 })
  })

  it('gợi ý khớp quy tắc với số liệu công đã lưu, có lý do giải thích', async () => {
    const p = await periodOf(openYm)
    const rules = await getRulesAt(monthRange(openYm).to)
    const rows = await db.monthlyRating.findMany({ where: { periodId: p.id } })
    for (const r of rows) {
      const f = r.suggestionReasons as { lateCounted: number; absentDays: number; warningLevel: number; text: string }
      expect(r.suggestedGrade).toBe(suggestGrade(f, rules.rating).grade)
      expect(f.text).toMatch(/^Vì sao gợi ý [ABC]/)
    }
    // Có người bị trễ tính ngưỡng trong dữ liệu mẫu → không phải tất cả đều gợi ý A
    expect(rows.some((r) => r.suggestedGrade !== 'A')).toBe(true)
  })
})

describe('luồng đầy đủ: xếp → nộp → chốt → khóa → nhân viên thấy → mở lại', () => {
  beforeAll(async () => {
    await openRatingPeriod(flowYm)
    await expiredLates(flowYm, 3)
    await recomputeSuggestions([{ employeeId: nv13, workDate: workDays(flowYm)[0]! }])
    const r = await rowOf(flowYm, nv13)
    const u = await db.user.findFirstOrThrow({ where: { employeeId: r.raterEmployeeId } })
    rater13 = (await loadActor(u.id))!
  })

  it('3 lượt trễ tính ngưỡng → gợi ý B; người khác không thấy/sửa dòng không phải của mình', async () => {
    const r = await rowOf(flowYm, nv13)
    expect(r.suggestedGrade).toBe('B')
    expect((r.suggestionReasons as { lateCounted: number }).lateCounted).toBe(3)
    await expect(setRating(manager, { id: r.id, grade: 'B' })).rejects.toBeInstanceOf(ForbiddenError)
    const board = await ratingBoard(rater13, flowYm)
    expect(board.groups).toHaveLength(1)
    expect(board.groups[0]!.rows.every((x) => x.rater.id === rater13.employeeId)).toBe(true)
  })

  it('C hoặc khác gợi ý mà không nhận xét → không lưu được; còn dòng chưa xếp → không nộp được', async () => {
    const r = await rowOf(flowYm, nv13)
    await expect(setRating(rater13, { id: r.id, grade: 'C' })).rejects.toBeInstanceOf(BusinessError)
    await expect(setRating(rater13, { id: r.id, grade: 'A' })).rejects.toBeInstanceOf(BusinessError)
    // Ràng buộc CSDL cũng chặn khi đi vòng qua service
    await expect(db.monthlyRating.updateMany({ where: { id: r.id }, data: { grade: 'C', comment: null } })).rejects.toThrow()
    await expect(submitRatings(rater13, flowYm)).rejects.toThrow(/chưa xếp loại/)
  })

  it('áp gợi ý A/B cho dòng chưa xếp; gợi ý đổi sau đó → giữ xếp loại, ghi chú hệ thống; nộp được', async () => {
    const res = await applySuggestions(rater13, flowYm)
    expect(res.applied).toBeGreaterThan(0)
    expect((await rowOf(flowYm, nv13)).grade).toBe('B')
    // Thêm 2 lượt trễ → 5 lượt → gợi ý C
    await expiredLates(flowYm, 2, 3)
    await recomputeSuggestions([{ employeeId: nv13, workDate: workDays(flowYm)[3]! }])
    const r = await rowOf(flowYm, nv13)
    expect(r.suggestedGrade).toBe('C')
    expect(r.grade).toBe('B')
    expect(r.comment).toMatch(/^\[Hệ thống\] Gợi ý đổi từ B sang C/)
    await setRating(rater13, { id: r.id, grade: 'C', comment: '5 lượt trễ không giải trình trong tháng.' })
    expect(await submitRatings(rater13, flowYm)).toMatchObject({ count: expect.any(Number) })
    const board = await ratingBoard(hr, flowYm)
    expect(board.groups.find((g) => g.rater.id === rater13.employeeId)?.submittedAt).toBeTruthy()
  })

  it('nhân viên chưa thấy kết quả khi kỳ còn mở', async () => {
    expect((await employeeRatings(nv13)).some((x) => x.month === flowYm)).toBe(false)
  })

  it('chốt kỳ: còn người chưa nộp → phải “Chốt dù còn thiếu” có lý do; dòng chưa xếp nhận gợi ý; gửi mail', async () => {
    await expect(closePeriod(manager, { month: flowYm })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(closePeriod(hr, { month: flowYm })).rejects.toThrow(/chưa nộp/)
    await expect(closePeriod(hr, { month: flowYm, force: true })).rejects.toBeInstanceOf(BusinessError)
    const res = await closePeriod(hr, { month: flowYm, force: true, note: 'Hết hạn, chốt theo gợi ý.' })
    expect(res.filled).toBeGreaterThan(0)
    expect(res.mails).toBeGreaterThan(0)
    const p = await periodOf(flowYm)
    expect(p.status).toBe('CLOSED')
    expect(await db.monthlyRating.count({ where: { periodId: p.id, grade: null } })).toBe(0)
    const mail = await db.emailOutbox.findFirst({ where: { templateCode: 'rating-published', dedupeKey: { startsWith: `rating-published:${flowYm}:${nv13}:` } } })
    expect(mail).toBeTruthy()
  })

  it('kỳ đã chốt: service từ chối sửa, trigger CSDL chặn cập nhật trực tiếp; nhân viên thấy kết quả', async () => {
    const r = await rowOf(flowYm, nv13)
    await expect(setRating(rater13, { id: r.id, grade: 'C', comment: 'Sửa sau chốt' })).rejects.toThrow(/Kỳ đã chốt/)
    await expect(db.monthlyRating.updateMany({ where: { id: r.id }, data: { comment: 'đổi' } })).rejects.toThrow(/Kỳ xếp loại đã chốt/)
    const mine = await employeeRatings(nv13)
    expect(mine.find((x) => x.month === flowYm)).toMatchObject({ grade: 'C', comment: '5 lượt trễ không giải trình trong tháng.' })
    expect(mine.map((x) => x.month)).toEqual([...mine.map((x) => x.month)].sort().reverse())
  })

  it('HR mở lại kỳ (ghi audit) → người xếp loại sửa được; chốt lại', async () => {
    await expect(reopenPeriod(manager, { month: flowYm, reason: 'Sai sót' })).rejects.toBeInstanceOf(ForbiddenError)
    await reopenPeriod(hr, { month: flowYm, reason: 'Phúc khảo theo đơn của nhân viên.' })
    const r = await rowOf(flowYm, nv13)
    await setRating(rater13, { id: r.id, grade: 'B', comment: 'Phúc khảo: 2 lượt trễ có lý do chính đáng.' })
    const p = await periodOf(flowYm)
    expect(await db.auditLog.count({ where: { action: 'rating.reopen', entityId: p.id } })).toBe(1)
    await closePeriod(hr, { month: flowYm, force: true, note: 'Chốt lại sau phúc khảo.' })
    expect((await employeeRatings(nv13)).find((x) => x.month === flowYm)?.grade).toBe('B')
  })
})

describe('job rating-reminders theo Quy tắc', () => {
  it('chỉ gửi nhắc vào ngày có trong rating.reminderDays (mặc định 3 và 5)', async () => {
    const rules = await getRulesAt(today)
    expect(rules.rating.reminderDays).toEqual([3, 5])
    const before = await db.emailOutbox.count()
    expect(await ratingReminders(`${today.slice(0, 7)}-04`)).toBe(0)
    expect(await db.emailOutbox.count()).toBe(before)
  })
})
