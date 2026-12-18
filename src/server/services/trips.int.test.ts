import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { db } from '@/server/db'
import * as storage from '@/server/storage'
import { BusinessError, ForbiddenError, type Actor } from '@/server/actor'
import { tripSchema } from '@/lib/schemas/trip'
import { abroadToday, cancelTrip, createTrip, getTrip, memberChecks, myTrips, setActualReturn, submitTripReport, tripDailySweep, upsertPassport } from './trips'
import { actorOf, employeeIdOf, without } from '@/test/actors'
import { addDaysKey, dateKeyOfDbDate, dbDate, todayKey, type DateKey } from '@/lib/time'

/**
 * Phase 9 — M3 Công tác nước ngoài (PRD 5.4, Backend Schema 2.5). Seed test có: chuyến 215 đang đi (manager, nv02),
 * chuyến 188 đã về quá hạn báo cáo (hr2, nv05), chuyến 240 sắp đi (nv03), chuyến 96 đã báo cáo (năm trước).
 */
const today = todayKey()
let hr: Actor, leader: Actor, manager: Actor, nv05: Actor, hr2: Actor
const id: Record<string, string> = {}

const base = (o: Partial<Parameters<typeof createTrip>[1]> = {}) =>
  tripSchema.parse({
    decisionNo: `T-${randomUUID().slice(0, 6)}`,
    decisionDate: today,
    purpose: 'Chuyến kiểm thử',
    countries: ['JP'],
    departOn: addDaysKey(today, 40),
    returnOn: addDaysKey(today, 45),
    members: [{ employeeId: id.nv13!, isLeader: true }],
    ...o,
  })

async function reportFile(actor: Actor) {
  const fid = randomUUID()
  const key = `trip-report/${today.slice(0, 4)}/${today.slice(5, 7)}/${fid}.pdf`
  await storage.put(key, Buffer.from('%PDF-1.4\n%%EOF\n'))
  await db.file.create({ data: { id: fid, storageKey: key, originalName: 'bao-cao.pdf', mimeType: 'application/pdf', sizeBytes: 16, sha256: '0'.repeat(64), category: 'trip-report', uploadedBy: actor.userId } })
  return fid
}
const tripByNo = (no: string) => db.overseasTrip.findFirstOrThrow({ where: { decisionNo: no } })

beforeAll(async () => {
  ;[hr, leader, manager, nv05, hr2] = (await Promise.all(['hr', 'leader', 'manager', 'nv05', 'hr2'].map(actorOf))) as [Actor, Actor, Actor, Actor, Actor]
  for (const l of ['nv13', 'nv02', 'nv14', 'nv16', 'manager']) id[l] = await employeeIdOf(l)
})

describe('cảnh báo khi thêm người đi', () => {
  it('hộ chiếu còn 5 tháng → cảnh báo; chưa có hộ chiếu; trùng chuyến; Đảng viên chỉ hiện với PARTY_VIEW', async () => {
    const w = await memberChecks(hr, { employeeIds: [id.nv13!, id.nv14!, id.manager!], departOn: today, returnOn: addDaysKey(today, 2) })
    expect(w[id.nv13!]!.map((x) => x.code)).toContain('PASSPORT_EXPIRING')
    expect(w[id.nv14!]!.map((x) => x.code)).toEqual(['NO_PASSPORT'])
    expect(w[id.manager!]!.map((x) => x.code).sort()).toEqual(['OVERLAP', 'PARTY_MEMBER'])
    const noParty = await memberChecks(without(hr, 'PARTY_VIEW'), { employeeIds: [id.manager!], departOn: today, returnOn: addDaysKey(today, 2) })
    expect(noParty[id.manager!]!.map((x) => x.code)).toEqual(['OVERLAP'])
    await expect(memberChecks(manager, { employeeIds: [id.nv13!], departOn: today, returnOn: today })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('tạo chuyến với người có hộ chiếu còn 5 tháng → tạo được, trả số cảnh báo; chi tiết chuyến hiện cảnh báo', async () => {
    const r = await createTrip(hr, base())
    expect(r.warningCount).toBeGreaterThan(0)
    const t = await getTrip(hr, r.id)
    expect(t.status).toBe('PLANNED')
    expect(t.members[0]!.warnings.map((x) => x.code)).toContain('PASSPORT_EXPIRING')
    expect(t.members[0]!.passport?.masked).toMatch(/^••••\d{4}$/)
    // Hộ chiếu mới cùng loại thay hộ chiếu hiện hành → hết cảnh báo
    await upsertPassport(hr, { employeeId: id.nv13!, number: 'C7654321', type: 'ORDINARY', issuedOn: today, expiresOn: addDaysKey(today, 3650), heldByOrg: false })
    expect(await db.passport.count({ where: { employeeId: id.nv13!, isCurrent: true } })).toBe(1)
    const w = await memberChecks(hr, { employeeIds: [id.nv13!], departOn: addDaysKey(today, 40), returnOn: addDaysKey(today, 45), tripId: r.id })
    expect(w[id.nv13!]!.map((x) => x.code)).toEqual(['PARTY_MEMBER']) // nv13 là Đảng viên trong seed
  })

  it('schema: đúng một trưởng đoàn, ngày về ≥ ngày đi', () => {
    expect(tripSchema.safeParse({ ...base(), members: [{ employeeId: id.nv13!, isLeader: false }] }).success).toBe(false)
    expect(tripSchema.safeParse({ ...base(), returnOn: addDaysKey(today, 30) }).success).toBe(false)
  })
})

describe('ngày công tác trong bảng công', () => {
  it('“Đang ở nước ngoài hôm nay” đúng với chuyến đang đi', async () => {
    const list = await abroadToday()
    const ids = list.map((x) => x.employee.id).sort()
    expect(ids).toEqual([id.manager!, id.nv02!].sort())
    expect(list[0]!.countries).toEqual(expect.arrayContaining(['Nhật Bản']))
  })

  it('ngày công tác không sinh lượt trễ: tạo chuyến phủ ngày đã có lượt trễ → lượt trễ hủy, ngày thành TRIP; hủy chuyến → tính lại', async () => {
    const late = await db.lateIncident.findFirstOrThrow({ where: { status: { in: ['PENDING', 'SUBMITTED', 'EXPIRED'] }, workDate: { lt: dbDate(addDaysKey(today, -7)) }, employee: { tripMemberships: { none: {} } } }, orderBy: { workDate: 'desc' } })
    const day = dateKeyOfDbDate(late.workDate) as DateKey
    const r = await createTrip(hr, base({ departOn: addDaysKey(day, -1), returnOn: addDaysKey(day, 1), members: [{ employeeId: late.employeeId, isLeader: true }] }))
    expect(r.cancelledLates).toBeGreaterThanOrEqual(1)
    expect((await db.lateIncident.findUniqueOrThrow({ where: { id: late.id } })).status).toBe('CANCELLED')
    const d = await db.attendanceDay.findFirstOrThrow({ where: { employeeId: late.employeeId, workDate: late.workDate } })
    expect(d.dayType).toBe('TRIP')
    expect((await getTrip(hr, r.id)).status).toBe('RETURNED')
    await cancelTrip(hr, { id: r.id, reason: 'Nhập nhầm chuyến kiểm thử' })
    const d2 = await db.attendanceDay.findFirstOrThrow({ where: { employeeId: late.employeeId, workDate: late.workDate } })
    expect(d2.dayType).toBe('WORKDAY')
    await expect(cancelTrip(hr, { id: r.id, reason: 'Lần hai' })).rejects.toBeInstanceOf(BusinessError)
  })

  it('ghi ngày về thực tế: không trước ngày đi, không sau hôm nay', async () => {
    const t = await tripByNo('215/QĐ-TCT')
    await expect(setActualReturn(hr, { id: t.id, actualReturnOn: addDaysKey(today, 1) })).rejects.toBeInstanceOf(BusinessError)
    await expect(setActualReturn(hr, { id: t.id, actualReturnOn: addDaysKey(today, -10) })).rejects.toBeInstanceOf(BusinessError)
  })
})

describe('báo cáo sau chuyến', () => {
  it('quá hạn chưa nộp báo cáo → mail cho người đi và HR; chạy lại không gửi trùng', async () => {
    const t = await tripByNo('188/QĐ-TCT')
    const before = await db.emailOutbox.count({ where: { templateCode: 'trip-report-due' } })
    const r = await tripDailySweep(today)
    expect(r.mails).toBeGreaterThanOrEqual(3) // 2 người đi + ít nhất 1 HR
    const hrMails = await db.emailOutbox.findMany({ where: { dedupeKey: { startsWith: `trip-report-hr:${t.id}:` } } })
    expect(hrMails.length).toBeGreaterThanOrEqual(2) // hr, hr2
    expect(JSON.stringify(hrMails[0]!.data)).toContain('chưa nộp báo cáo')
    expect(await db.emailOutbox.count({ where: { dedupeKey: `trip-report:${t.id}:${nv05.employeeId}:overdue` } })).toBe(1)
    const again = await tripDailySweep(today)
    expect(again.mails).toBe(0)
    expect(await db.emailOutbox.count({ where: { templateCode: 'trip-report-due' } })).toBe(before + r.mails)
  })

  it('người đi nộp báo cáo; người ngoài đoàn không nộp được; đủ cả đoàn → REPORTED', async () => {
    const t = await tripByNo('188/QĐ-TCT')
    const mine = await myTrips(nv05)
    const m = mine.find((x) => x.id === t.id)!
    expect(m).toMatchObject({ status: 'OVERDUE', canSubmit: true })
    expect(m.daysLeft).toBeLessThan(0)
    await expect(submitTripReport(manager, { tripId: t.id, fileId: await reportFile(manager) })).rejects.toBeInstanceOf(ForbiddenError)
    const r1 = await submitTripReport(nv05, { tripId: t.id, fileId: await reportFile(nv05), summary: 'Tham dự đủ 3 phiên.' })
    expect(r1.allReported).toBe(false)
    expect((await tripByNo('188/QĐ-TCT')).status).toBe('RETURNED')
    // nv05 không xem được báo cáo của người khác, HR xem được
    const r2 = await submitTripReport(hr2, { tripId: t.id, fileId: await reportFile(hr2), summary: 'Đã trình bày tham luận.' })
    expect(r2.allReported).toBe(true)
    expect((await tripByNo('188/QĐ-TCT')).status).toBe('REPORTED')
    const asHr = await getTrip(hr, t.id)
    expect(asHr.members.every((x) => x.reportSubmittedAt && x.reportFile)).toBe(true)
    await expect(submitTripReport(nv05, { tripId: t.id, fileId: await reportFile(nv05) })).rejects.toThrow(/hoàn tất báo cáo/)
  })

  it('chưa về thì chưa nộp; chi tiết chuyến: người trong đoàn xem được, người ngoài bị chặn; LEADER chỉ xem', async () => {
    const t = await tripByNo('240/QĐ-TCT')
    const nv03 = await actorOf('nv03')
    await expect(submitTripReport(nv03, { tripId: t.id, fileId: await reportFile(nv03) })).rejects.toThrow(/sau khi chuyến đã về/)
    await expect(getTrip(nv05, t.id)).rejects.toBeInstanceOf(ForbiddenError)
    expect((await getTrip(nv03, t.id)).isStaff).toBe(false)
    expect((await getTrip(leader, t.id)).canEdit).toBe(false)
    await expect(createTrip(leader, base())).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('job daily-alerts: trạng thái theo ngày', () => {
  it('PLANNED → ONGOING khi tới ngày đi → RETURNED sau ngày về', async () => {
    const t = await tripByNo('240/QĐ-TCT')
    await tripDailySweep(addDaysKey(today, 21))
    expect((await tripByNo('240/QĐ-TCT')).status).toBe('ONGOING')
    await tripDailySweep(addDaysKey(today, 28))
    expect((await db.overseasTrip.findUniqueOrThrow({ where: { id: t.id } })).status).toBe('RETURNED')
  })
})
