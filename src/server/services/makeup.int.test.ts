import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { db } from '@/server/db'
import * as storage from '@/server/storage'
import { BusinessError, type Actor } from '@/server/actor'
import { makeupSchema } from '@/lib/schemas/makeup'
import { cancelMakeupRequest, confirmShortfall, createMakeupRequest, decideMakeup, reconcileMakeupForImport, updateMakeupRequest } from './makeup'
import { lateStatusChanged } from './late'
import { evaluateWarnings } from './warnings'
import { actorOf, employeeIdOf } from '@/test/actors'
import { addDaysKey, dbDate, instantAt, isoWeekday, todayKey, type DateKey } from '@/lib/time'

/**
 * Phase 7 — cảnh báo đi trễ (Backend Schema 6.6) và công bù (6.8), trên nhân viên nv13 (Đội Khai thác,
 * ca 06:30–15:30 Thứ 2–Thứ 7, người duyệt manager2). Lượt trễ được ghi thẳng vào CSDL ở các ngày nv13 chưa có lượt trễ.
 */
const today = todayKey()
let nv13: Actor, manager2: Actor, hr: Actor
let emp = '', mgr2 = ''
const email: Record<string, string> = {}

async function mkLate(date: DateKey, minutes: number, status: 'PENDING' | 'SUBMITTED' | 'REJECTED' | 'EXPIRED', dueAt: Date) {
  await db.lateIncident.createMany({
    data: [{ employeeId: emp, workDate: dbDate(date), shiftStartAt: instantAt(date, 390), firstInAt: instantAt(date, 390 + minutes), minutesLate: minutes, status, explanationDueAt: dueAt, approverEmployeeId: mgr2 }],
  })
  return (await db.lateIncident.findFirstOrThrow({ where: { employeeId: emp, workDate: dbDate(date) }, select: { id: true } })).id
}
const late = (id: string) => db.lateIncident.findUniqueOrThrow({ where: { id }, select: { status: true, explanationDueAt: true, countsTowardThreshold: true, statusBeforeMakeup: true } })

async function planFile(actor: Actor) {
  const id = randomUUID()
  const key = `makeup-plan/${today.slice(0, 4)}/${today.slice(5, 7)}/${id}.pdf`
  await storage.put(key, Buffer.from('%PDF-1.4\n%%EOF\n'))
  await db.file.create({ data: { id, storageKey: key, originalName: 'ke-hoach.pdf', mimeType: 'application/pdf', sizeBytes: 16, sha256: '0'.repeat(64), category: 'makeup-plan', uploadedBy: actor.userId } })
  return id
}

/** Các ngày làm việc gần đây (Thứ 2–Thứ 7) mà nv13 chưa có lượt trễ. */
const freeDays: DateKey[] = []
let sunday: DateKey
const nextFree = () => freeDays.shift()!
const inDays = (n: number) => new Date(Date.now() + n * 24 * 3600_000)
async function punch(...at: Date[]) {
  const imp = await db.attendanceImport.create({ data: { status: 'DONE', createdBy: hr.userId } })
  await db.attendancePunch.createMany({ data: at.map((punchedAt) => ({ employeeId: emp, punchedAt, importId: imp.id })) })
}

beforeAll(async () => {
  ;[nv13, manager2, hr] = (await Promise.all(['nv13', 'manager2', 'hr'].map(actorOf))) as [Actor, Actor, Actor]
  emp = await employeeIdOf('nv13')
  mgr2 = await employeeIdOf('manager2')
  for (const l of ['nv13', 'manager2', 'hr', 'hr2', 'leader']) email[l] = `${l}@donvi.vn`
  const taken = new Set((await db.lateIncident.findMany({ where: { employeeId: emp }, select: { workDate: true } })).map((r) => r.workDate.toISOString().slice(0, 10)))
  for (let i = 1; i <= 20 && freeDays.length < 8; i++) {
    const d = addDaysKey(today, -i)
    if (isoWeekday(d) <= 6 && !taken.has(d)) freeDays.push(d)
  }
  sunday = addDaysKey(today, 1)
  while (isoWeekday(sunday) !== 7) sunday = addDaysKey(sunday, 1)
})
afterAll(async () => {
  await db.$disconnect()
})

describe('Phase 7 — cảnh báo đi trễ', () => {
  const outbox = (ym: string, level: number) => db.emailOutbox.findMany({ where: { dedupeKey: `warning:${emp}:${ym}:L${level}` } })
  const days = (ym: string) => Array.from({ length: 6 }, (_, i) => `${ym}-${String(5 + i).padStart(2, '0')}`).filter((d) => isoWeekday(d) <= 6)

  it('3 lượt không chấp nhận → đúng 1 mail mức 1 (nhân viên + CC quản lý); chạy lại không gửi thêm', async () => {
    const d = days('2026-10')
    for (const x of d.slice(0, 3)) await mkLate(x, 10, 'REJECTED', inDays(-30))
    await lateStatusChanged([{ employeeId: emp, workDate: d[0]! }])
    await evaluateWarnings(emp, '2026-10')
    const m = await outbox('2026-10', 1)
    expect(m).toHaveLength(1)
    expect(m[0]!.toAddresses).toEqual([email.nv13])
    expect(m[0]!.ccAddresses).toContain(email.manager2)
    expect(m[0]!.ccAddresses).not.toContain(email.hr)
    expect(await outbox('2026-10', 2)).toHaveLength(0)
  })

  it('lượt thứ 5 → mức 2, mail tới cả HR', async () => {
    const d = days('2026-10')
    for (const x of d.slice(3, 5)) await mkLate(x, 10, 'EXPIRED', inDays(-30))
    await evaluateWarnings(emp, '2026-10')
    const m = await outbox('2026-10', 2)
    expect(m).toHaveLength(1)
    expect(m[0]!.ccAddresses).toEqual(expect.arrayContaining([email.manager2, email.hr, email.hr2]))
    expect(await db.lateWarning.count({ where: { employeeId: emp, month: dbDate('2026-10-01') } })).toBe(2)
    expect(await outbox('2026-10', 3)).toHaveLength(0) // tháng 9 chưa có mức 2
  })

  it('mức 2 hai tháng liền → mức 3 tới HR + LEADER', async () => {
    const d = days('2026-11').slice(0, 5)
    for (const x of d) await mkLate(x, 30, 'EXPIRED', inDays(-30))
    const created = await evaluateWarnings(emp, '2026-11')
    expect(created).toEqual([1, 2, 3])
    const m = await outbox('2026-11', 3)
    expect(m).toHaveLength(1)
    expect(m[0]!.toAddresses).toEqual(expect.arrayContaining([email.hr, email.leader]))
    expect(m[0]!.toAddresses).not.toContain(email.nv13)
  })

  it('giải trình được chấp nhận sau đó: số lượt giảm nhưng cảnh báo đã gửi giữ nguyên', async () => {
    const r = await db.lateIncident.findFirstOrThrow({ where: { employeeId: emp, workDate: dbDate(days('2026-10')[0]!) } })
    await db.lateIncident.updateMany({ where: { id: r.id }, data: { status: 'ACCEPTED' } })
    await evaluateWarnings(emp, '2026-10')
    expect(await db.lateWarning.count({ where: { employeeId: emp, month: dbDate('2026-10-01') } })).toBe(2)
  })
})

describe('Phase 7 — công bù', () => {
  let file = ''
  let aLate = ''
  let aReq = ''
  beforeAll(async () => {
    file = await planFile(nv13)
  })

  it('đăng ký không có file kế hoạch bị chặn', async () => {
    const parsed = makeupSchema.safeParse({ lateIds: [], extras: [], sessions: [{ date: sunday, start: '08:00', end: '09:00' }], workDescription: 'Sắp xếp kho bãi khu B.' })
    expect(parsed.success).toBe(false)
    const id = await mkLate(nextFree(), 20, 'PENDING', inDays(2))
    await expect(
      createMakeupRequest(nv13, { lateIds: [id], extras: [], sessions: [{ date: sunday, start: '08:00', end: '09:00' }], workDescription: 'Sắp xếp kho bãi khu B.', planFileId: randomUUID() }),
    ).rejects.toBeInstanceOf(BusinessError)
    expect((await late(id)).status).toBe('PENDING')
    aLate = id
  })

  it('kiểm tra kế hoạch: thiếu phút, trùng ca thường (Thứ 7 của Đội Khai thác), hai buổi chồng giờ', async () => {
    let sat = addDaysKey(today, 1)
    while (isoWeekday(sat) !== 6) sat = addDaysKey(sat, 1)
    const base = { lateIds: [aLate], extras: [], workDescription: 'Sắp xếp kho bãi khu B.', planFileId: file }
    await expect(createMakeupRequest(nv13, { ...base, sessions: [{ date: sunday, start: '08:00', end: '08:10' }] })).rejects.toThrow(/thiếu/)
    const e1 = await createMakeupRequest(nv13, { ...base, sessions: [{ date: sat, start: '08:00', end: '09:00' }] }).catch((e: BusinessError) => e)
    expect((e1 as BusinessError).fieldErrors?.['sessions.0']).toMatch(/trùng ca/)
    const e2 = await createMakeupRequest(nv13, {
      ...base,
      sessions: [
        { date: sunday, start: '08:00', end: '09:00' },
        { date: sunday, start: '08:30', end: '09:30' },
      ],
    }).catch((e: BusinessError) => e)
    expect((e2 as BusinessError).fieldErrors?.['sessions.1']).toMatch(/trùng giờ/)
  })

  it('đăng ký → lượt trễ Chờ làm bù, hạn giải trình dừng; buổi trùng với đăng ký khác báo lỗi thân thiện', async () => {
    const r = await createMakeupRequest(nv13, { lateIds: [aLate], extras: [], sessions: [{ date: sunday, start: '08:00', end: '09:00' }], workDescription: 'Sắp xếp kho bãi khu B.', planFileId: file })
    aReq = r.id
    const l = await late(aLate)
    expect(l.status).toBe('MAKEUP_PENDING')
    expect(l.statusBeforeMakeup).toBe('PENDING')
    const other = await mkLate(nextFree(), 15, 'REJECTED', inDays(-5))
    const e = await createMakeupRequest(nv13, { lateIds: [other], extras: [], sessions: [{ date: sunday, start: '08:30', end: '09:30' }], workDescription: 'Kiểm đếm hàng tồn.', planFileId: await planFile(nv13) }).catch((x: BusinessError) => x)
    expect(e).toBeInstanceOf(BusinessError)
    expect((e as BusinessError).message).not.toMatch(/SQL|constraint|23P01/i)
    expect((e as BusinessError).fieldErrors?.['sessions.0']).toMatch(/Trùng buổi bù/)
    // Lượt trễ đã thuộc đăng ký khác thì không chọn lại được
    await expect(createMakeupRequest(nv13, { lateIds: [aLate], extras: [], sessions: [{ date: sunday, start: '13:00', end: '14:00' }], workDescription: 'Kiểm đếm hàng tồn.', planFileId: file })).rejects.toBeInstanceOf(BusinessError)
  })

  it('chỉ người duyệt được duyệt; bù đủ giờ → Đã bù, lượt trễ MADE_UP và không tính ngưỡng', async () => {
    await expect(decideMakeup(hr, { id: aReq, decision: 'APPROVE', note: null })).rejects.toBeInstanceOf(BusinessError)
    await decideMakeup(manager2, { id: aReq, decision: 'APPROVE', note: null })
    await expect(decideMakeup(manager2, { id: aReq, decision: 'REJECT', note: 'thử lại' })).rejects.toBeInstanceOf(BusinessError)
    await punch(instantAt(sunday, 7 * 60 + 55), instantAt(sunday, 9 * 60 + 5))
    const n = await reconcileMakeupForImport([emp], sunday, sunday, instantAt(sunday, 20 * 60))
    expect(n).toBe(1)
    const req = await db.makeupRequest.findUniqueOrThrow({ where: { id: aReq }, select: { status: true, sessions: { select: { actualMinutes: true } } } })
    expect(req.status).toBe('COMPLETED')
    expect(req.sessions[0]!.actualMinutes).toBe(60)
    const l = await late(aLate)
    expect(l.status).toBe('MADE_UP')
    expect(l.countsTowardThreshold).toBe(false)
  })

  it('bị từ chối → lượt trễ về trạng thái cũ, hạn giải trình nối tiếp phần còn lại', async () => {
    const due = inDays(1)
    const id = await mkLate(nextFree(), 25, 'PENDING', due)
    const r = await createMakeupRequest(nv13, { lateIds: [id], extras: [], sessions: [{ date: sunday, start: '10:00', end: '11:00' }], workDescription: 'Sắp xếp kho bãi khu C.', planFileId: await planFile(nv13) })
    await expect(decideMakeup(manager2, { id: r.id, decision: 'REJECT', note: null })).rejects.toBeInstanceOf(BusinessError)
    await decideMakeup(manager2, { id: r.id, decision: 'REJECT', note: 'Kế hoạch chưa rõ việc cần làm.' })
    const l = await late(id)
    expect(l.status).toBe('PENDING')
    expect(Math.abs(l.explanationDueAt.getTime() - due.getTime())).toBeLessThan(60_000)
    expect(await db.makeupTarget.count({ where: { makeupRequestId: r.id } })).toBe(0)
    expect(await db.makeupSession.count({ where: { makeupRequestId: r.id } })).toBe(0)
  })

  it('PENDING đã quá hạn khi đăng ký → bị từ chối thì chuyển thẳng Không giải trình (EXPIRED)', async () => {
    const id = await mkLate(nextFree(), 12, 'PENDING', inDays(-0.01))
    const r = await createMakeupRequest(nv13, { lateIds: [id], extras: [], sessions: [{ date: sunday, start: '11:00', end: '12:00' }], workDescription: 'Sắp xếp kho bãi khu D.', planFileId: await planFile(nv13) })
    await decideMakeup(manager2, { id: r.id, decision: 'REJECT', note: 'Không phù hợp.' })
    expect((await late(id)).status).toBe('EXPIRED')
  })

  it('yêu cầu bổ sung → sửa và gửi lại; hủy khi chưa duyệt → lượt trễ trở lại', async () => {
    const id = await mkLate(nextFree(), 30, 'SUBMITTED', inDays(1))
    const plan = await planFile(nv13)
    const r = await createMakeupRequest(nv13, { lateIds: [id], extras: [], sessions: [{ date: sunday, start: '13:00', end: '13:30' }], workDescription: 'Kiểm kê vật tư.', planFileId: plan })
    await decideMakeup(manager2, { id: r.id, decision: 'NEEDS_INFO', note: 'Bổ sung danh mục vật tư cần kiểm kê.' })
    expect((await late(id)).status).toBe('MAKEUP_PENDING')
    await expect(updateMakeupRequest(manager2, { id: r.id, lateIds: [id], extras: [], sessions: [{ date: sunday, start: '13:00', end: '13:30' }], workDescription: 'Kiểm kê vật tư.', planFileId: plan })).rejects.toThrow()
    await updateMakeupRequest(nv13, {
      id: r.id,
      lateIds: [id],
      extras: [{ date: addDaysKey(today, -1), kind: 'EARLY_LEAVE', minutes: 15 }],
      sessions: [{ date: sunday, start: '13:00', end: '14:00' }],
      workDescription: 'Kiểm kê vật tư: dây chằng, ma ní, pallet.',
      planFileId: plan,
    })
    const req = await db.makeupRequest.findUniqueOrThrow({ where: { id: r.id }, select: { status: true, requiredMinutes: true } })
    expect(req).toEqual({ status: 'PENDING', requiredMinutes: 45 })
    await cancelMakeupRequest(nv13, r.id)
    expect((await late(id)).status).toBe('SUBMITTED')
    await expect(cancelMakeupRequest(nv13, r.id)).rejects.toBeInstanceOf(BusinessError)
  })

  it('bù thiếu → quản lý không xác nhận → FAILED, lượt trễ về trạng thái cũ và tính lại ngưỡng', async () => {
    const id = await mkLate(nextFree(), 45, 'EXPIRED', inDays(-3))
    const r = await createMakeupRequest(nv13, { lateIds: [id], extras: [], sessions: [{ date: sunday, start: '15:00', end: '16:00' }], workDescription: 'Vệ sinh khu vực bãi container.', planFileId: await planFile(nv13) })
    expect((await late(id)).countsTowardThreshold).toBe(false)
    await decideMakeup(manager2, { id: r.id, decision: 'APPROVE', note: null })
    await punch(instantAt(sunday, 15 * 60), instantAt(sunday, 15 * 60 + 30))
    await reconcileMakeupForImport([emp], sunday, sunday, instantAt(sunday, 20 * 60))
    expect((await db.makeupRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe('SHORTFALL')
    expect((await late(id)).status).toBe('MAKEUP_PENDING')
    await expect(confirmShortfall(manager2, { id: r.id, decision: 'FAILED', note: null })).rejects.toBeInstanceOf(BusinessError)
    await confirmShortfall(manager2, { id: r.id, decision: 'FAILED', note: 'Chỉ làm 30/45 phút.' })
    const l = await late(id)
    expect(l.status).toBe('EXPIRED')
    expect(l.countsTowardThreshold).toBe(true)
    expect(await db.makeupSession.count({ where: { makeupRequestId: r.id } })).toBe(1) // buổi đã diễn ra được giữ lại
  })
})
