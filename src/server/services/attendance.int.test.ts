import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { db } from '@/server/db'
import * as storage from '@/server/storage'
import { BusinessError, ForbiddenError, loadActor, type Actor } from '@/server/actor'
import { processAttendanceImport } from './attendance-import'
import { deleteLeave, monthlyTimesheet, upsertLeave } from './attendance'
import { explanationSweep, getLateForReview, getMyLate, reassignApprover, reviewExplanations, submitExplanation } from './late'
import { actorOf, employeeIdOf } from '@/test/actors'
import { dbDate, fmtDateKey, instantAt, isoWeekday, todayKey } from '@/lib/time'

/**
 * Chấm công & đi trễ (Phase 6) trên ngày hôm nay — seed test chỉ ghi chấm công đến hôm qua,
 * nên hôm nay là ngày trống. Ca mặc định 07:30, ân hạn 5 phút, Thứ 2–Thứ 6.
 */
const today = todayKey()
const workday = isoWeekday(today) <= 5

let hr: Actor, manager: Actor, manager2: Actor, nv01: Actor, nv05: Actor
const emp: Record<string, string> = {}
const code: Record<string, string> = {}

async function importCsv(lines: string[]) {
  const csv = '\uFEFFMã;Ngày;Giờ\n' + lines.join('\n') + '\n'
  const key = `import/${today.slice(0, 4)}/${today.slice(5, 7)}/${randomUUID()}.csv`
  await storage.put(key, Buffer.from(csv, 'utf8'))
  const file = await db.file.create({
    data: { storageKey: key, originalName: 'cham-cong.csv', mimeType: 'text/csv', sizeBytes: csv.length, sha256: '0'.repeat(64), category: 'import', uploadedBy: hr.userId },
  })
  const imp = await db.attendanceImport.create({ data: { fileId: file.id, source: 'FILE', createdBy: hr.userId } })
  return processAttendanceImport(imp.id)
}

const d = fmtDateKey(today)
const incidentOf = (login: string) => db.lateIncident.findFirst({ where: { employeeId: emp[login], workDate: dbDate(today) } })
const outbox = (prefix: string, id: string) => db.emailOutbox.count({ where: { dedupeKey: `${prefix}:${id}` } })

beforeAll(async () => {
  ;[hr, manager, manager2, nv01, nv05] = (await Promise.all(['hr', 'manager', 'manager2', 'nv01', 'nv05'].map(actorOf))) as [Actor, Actor, Actor, Actor, Actor]
  for (const l of ['manager', 'nv05', 'nv07', 'nv09', 'nv10', 'nv11']) {
    emp[l] = await employeeIdOf(l)
    const e = await db.employee.findUniqueOrThrow({ where: { id: emp[l] }, select: { attendanceCode: true, code: true } })
    code[l] = e.attendanceCode ?? e.code
  }
})
afterAll(async () => {
  await db.$disconnect()
})

describe.skipIf(!workday)('Phase 6 — nhập chấm công, đi trễ, giải trình', () => {
  let firstStats: Awaited<ReturnType<typeof importCsv>>
  const lines = () => [
    `${code.nv05};${d};07:42:10`, // trễ 12 phút
    `${code.nv05};${d};17:05`,
    `${code.nv07};${d};07:50`, // trễ 20 phút → nghỉ phép sẽ hủy
    `${code.nv09};${d};07:35:59`, // trong ân hạn
    `${code.nv10};${d};08:00`, // trễ 30 phút → quên chấm công
    `${code.nv11};${d};07:45`, // trễ 15 phút → để quá hạn
    `9999;${d};07:00`, // mã không khớp
    `${code.nv05};32/13/2026;07:00`, // dòng lỗi
  ]

  it('Nhập file: ghi punch, tạo lượt trễ đúng số phút, mỗi lượt một mail', async () => {
    firstStats = await importCsv(lines())
    expect(firstStats.inserted).toBe(6)
    expect(firstStats.errors).toBe(1)
    expect(firstStats.unmatchedCodes).toEqual(['9999'])
    expect(firstStats.newLateIncidents).toBe(4)
    expect(firstStats.emailsQueued).toBe(4)
    const a = await incidentOf('nv05')
    expect(a?.minutesLate).toBe(12)
    expect(a?.status).toBe('PENDING')
    expect(a?.approverEmployeeId).toBe(emp.manager)
    expect(await incidentOf('nv09')).toBeNull()
    expect(await outbox('late-request', a!.id)).toBe(1)
  })

  it('Nhập lại cùng file → không punch mới, không lượt trễ mới, không mail mới', async () => {
    const before = await db.emailOutbox.count()
    const s = await importCsv(lines())
    expect(s.inserted).toBe(0)
    expect(s.duplicates).toBe(6)
    expect(s.newLateIncidents).toBe(0)
    expect(s.emailsQueued).toBe(0)
    expect(await db.emailOutbox.count()).toBe(before)
    expect(await db.lateIncident.count({ where: { workDate: dbDate(today), employeeId: { in: Object.values(emp) } } })).toBe(4)
  })

  it('Chỉ chủ lượt trễ xem/giải trình; quản lý ngoài phạm vi không xem được', async () => {
    const a = (await incidentOf('nv05'))!
    await expect(getMyLate(nv01, a.id)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(submitExplanation(nv01, { id: a.id, reasonCode: 'TRAFFIC', content: 'Xe hỏng giữa đường.' })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(getLateForReview(manager2, a.id)).rejects.toBeInstanceOf(ForbiddenError)
    const r = await getLateForReview(manager, a.id)
    expect(r.canReview).toBe(false) // chưa gửi giải trình
    // Bảng công: quản lý trong phạm vi xem được, ngoài phạm vi / đồng nghiệp thì không
    const month = today.slice(0, 7)
    expect((await monthlyTimesheet(manager, emp.nv05!, month)).rows.length).toBeGreaterThan(0)
    await expect(monthlyTimesheet(manager2, emp.nv05!, month)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(monthlyTimesheet(nv01, emp.nv05!, month)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('Gửi giải trình → SUBMITTED; người duyệt chấp nhận một lần, lần hai bị chặn', async () => {
    const a = (await incidentOf('nv05'))!
    await submitExplanation(nv05, { id: a.id, reasonCode: 'TRAFFIC', content: 'Xe hỏng giữa đường, phải gọi cứu hộ.' })
    expect((await incidentOf('nv05'))!.status).toBe('SUBMITTED')
    // Sửa lại khi đang chờ duyệt vẫn được, không gửi mail báo lần hai
    await submitExplanation(nv05, { id: a.id, reasonCode: 'TRAFFIC', content: 'Xe hỏng giữa đường Nguyễn Văn Linh.' })
    expect(await outbox('late-submitted', a.id)).toBeLessThanOrEqual(1)
    // HR không phải người duyệt được giao → không xử lý được
    await expect(reviewExplanations(hr, { ids: [a.id], decision: 'ACCEPT' })).rejects.toBeInstanceOf(BusinessError)
    const res = await reviewExplanations(manager, { ids: [a.id], decision: 'ACCEPT' })
    expect(res.count).toBe(1)
    await expect(reviewExplanations(manager, { ids: [a.id], decision: 'REJECT', note: 'Thử duyệt lại' })).rejects.toBeInstanceOf(BusinessError)
    const after = await db.lateIncident.findUniqueOrThrow({ where: { id: a.id }, select: { status: true, countsTowardThreshold: true, explanation: { select: { decision: true, decidedBy: true } } } })
    expect(after.status).toBe('ACCEPTED')
    expect(after.countsTowardThreshold).toBe(false)
    expect(after.explanation?.decidedBy).toBe(manager.userId)
    expect(await outbox('late-decision', a.id)).toBe(1)
    await expect(submitExplanation(nv05, { id: a.id, reasonCode: 'TRAFFIC', content: 'Sửa sau khi đã duyệt.' })).rejects.toBeInstanceOf(BusinessError)
  })

  it('Quên chấm công: giờ thực tế không được muộn hơn giờ máy; chấp nhận → sửa ngày công', async () => {
    const c = (await incidentOf('nv10'))!
    const nv10 = await loadActor((await db.user.findFirstOrThrow({ where: { employeeId: emp.nv10 } })).id)
    await expect(submitExplanation(nv10!, { id: c.id, reasonCode: 'FORGOT_PUNCH', content: 'Quên quẹt thẻ ở cổng.', actualInTime: '08:05' })).rejects.toBeInstanceOf(BusinessError)
    await expect(submitExplanation(nv10!, { id: c.id, reasonCode: 'FORGOT_PUNCH', content: 'Quên quẹt thẻ ở cổng.' })).rejects.toBeInstanceOf(BusinessError)
    await submitExplanation(nv10!, { id: c.id, reasonCode: 'FORGOT_PUNCH', content: 'Quên quẹt thẻ ở cổng.', actualInTime: '07:25' })
    await reviewExplanations(manager, { ids: [c.id], decision: 'ACCEPT' })
    const day = await db.attendanceDay.findUniqueOrThrow({ where: { employeeId_workDate: { employeeId: emp.nv10!, workDate: dbDate(today) } } })
    expect(day.minutesLate).toBe(0)
    expect(day.firstIn?.getTime()).toBe(instantAt(today, 7 * 60 + 25).getTime())
  })

  it('Nhập nghỉ có phép trùng ngày trễ → lượt trễ bị hủy', async () => {
    const leave = await upsertLeave(hr, { employeeId: emp.nv07!, fromDate: today, toDate: today, part: 'FULL', leaveType: 'Phép năm', note: null })
    expect(leave.cancelled).toBe(1)
    expect((await incidentOf('nv07'))!.status).toBe('CANCELLED')
    const l = await db.leave.findFirstOrThrow({ where: { employeeId: emp.nv07, fromDate: dbDate(today) } })
    await deleteLeave(hr, l.id)
    // Lượt đã hủy không tự sống lại và không sinh lượt mới / mail mới
    expect(await db.lateIncident.count({ where: { employeeId: emp.nv07, workDate: dbDate(today) } })).toBe(1)
  })

  it('HR chuyển người duyệt, không chuyển cho chính người đi trễ', async () => {
    const e = (await incidentOf('nv11'))!
    await expect(reassignApprover(hr, { ids: [e.id], approverEmployeeId: emp.nv11!, note: null })).rejects.toBeInstanceOf(BusinessError)
    await expect(reassignApprover(manager, { ids: [e.id], approverEmployeeId: emp.nv09!, note: null })).rejects.toBeInstanceOf(ForbiddenError)
    const r = await reassignApprover(hr, { ids: [e.id], approverEmployeeId: emp.nv09!, note: 'Trưởng phòng đi công tác' })
    expect(r.count).toBe(1)
    await reassignApprover(hr, { ids: [e.id], approverEmployeeId: emp.manager!, note: null })
  })

  it('Job quét: nhắc đúng một lần sau 1 ngày làm việc, quá hạn → EXPIRED (tính vào ngưỡng)', async () => {
    const e = (await incidentOf('nv11'))!
    const beforeDue = new Date(e.explanationDueAt.getTime() - 60_000)
    await explanationSweep(beforeDue)
    await explanationSweep(beforeDue)
    expect(await outbox('late-reminder', e.id)).toBe(1)
    expect((await incidentOf('nv11'))!.reminderSentAt).not.toBeNull()
    expect((await incidentOf('nv11'))!.status).toBe('PENDING')

    await explanationSweep(new Date(e.explanationDueAt.getTime() + 60_000))
    const after = (await incidentOf('nv11'))!
    expect(after.status).toBe('EXPIRED')
    expect(after.countsTowardThreshold).toBe(true)
    expect(await db.auditLog.count({ where: { action: 'late.expire', entityId: e.id } })).toBe(1)
    const nv11 = await loadActor((await db.user.findFirstOrThrow({ where: { employeeId: emp.nv11 } })).id)
    await expect(submitExplanation(nv11!, { id: e.id, reasonCode: 'TRAFFIC', content: 'Gửi sau khi quá hạn.' })).rejects.toBeInstanceOf(BusinessError)
  })
})
