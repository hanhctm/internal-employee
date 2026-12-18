import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import ExcelJS from 'exceljs'
import { db } from '@/server/db'
import * as storage from '@/server/storage'
import { BusinessError, ForbiddenError, type Actor } from '@/server/actor'
import { codesFromExcel, createAwardDecision, deleteAward, eligibility, employeeAwards, listAwards, resolveEmployeeCodes } from './awards'
import { actorOf, employeeIdOf } from '@/test/actors'
import { todayKey } from '@/lib/time'

/**
 * Phase 9 — M4 Thi đua khen thưởng (PRD 5.5, Backend Schema 2.6 + 6.11). Seed test: xếp loại đã chốt 01/2025 → 3 tháng trước
 * (nv03 có C 03/2026, nv04 chỉ 3 tháng A trong 6T đầu 2026, nv06 có C 07/2025); LĐTT 2025 cho nv01, nv02, manager; KT 6T/2026 cho nv01.
 */
const today = todayKey()
let hr: Actor, leader: Actor, manager: Actor, nv01: Actor
const id: Record<string, string> = {}
const type: Record<string, string> = {}
const rowOf = <T extends { employee: { id: string } }>(rows: T[], login: string) => rows.find((r) => r.employee.id === id[login])!

beforeAll(async () => {
  ;[hr, leader, manager, nv01] = (await Promise.all(['hr', 'leader', 'manager', 'nv01'].map(actorOf))) as [Actor, Actor, Actor, Actor]
  for (const l of ['nv01', 'nv02', 'nv03', 'nv04', 'nv06', 'nv07', 'nv12', 'nv13', 'hr', 'leader', 'manager']) id[l] = await employeeIdOf(l)
  for (const t of await db.awardType.findMany()) type[t.code] = t.id
})

describe('gợi ý đủ điều kiện (khớp dữ liệu xếp loại seed)', () => {
  it('Khen thưởng 6 tháng đầu 2026: không tháng C và ≥ 6 tháng A', async () => {
    const e = await eligibility(hr, { awardTypeId: type.KT_6T!, year: 2026 })
    expect(e.configured).toBe(true)
    expect(rowOf(e.rows, 'nv03')).toMatchObject({ eligible: false, counts: { C: 1 } })
    expect(rowOf(e.rows, 'nv03').reasons.join(' ')).toMatch(/Có 1 tháng loại C/)
    expect(rowOf(e.rows, 'nv04').reasons).toEqual(['Chỉ có 3 tháng loại A (cần ≥ 6).'])
    expect(rowOf(e.rows, 'nv12')).toMatchObject({ eligible: true, counts: { A: 6, rated: 6 } }) // vào làm 12/2025 — đủ 6 tháng
    expect(rowOf(e.rows, 'nv01')).toMatchObject({ eligible: true, awardedDecision: '412/QĐ-TCT' })
    expect(rowOf(e.rows, 'leader').reasons[0]).toMatch(/Chưa đủ 6 tháng được xếp loại \(có 0\)/)
  })

  it('LĐTT 2025: đủ 12 tháng, không tháng C; vào làm giữa năm → không đủ', async () => {
    const e = await eligibility(hr, { awardTypeId: type.LDTT!, year: 2025 })
    expect(rowOf(e.rows, 'nv07').eligible).toBe(true)
    expect(rowOf(e.rows, 'nv06').reasons).toEqual(['Có 1 tháng loại C.'])
    expect(rowOf(e.rows, 'nv13').reasons[0]).toMatch(/Chưa đủ 12 tháng/) // vào làm 05/2025
    expect(rowOf(e.rows, 'hr').eligible).toBe(false) // vào làm 04/2025
  })

  it('CSTĐ 2025 yêu cầu LĐTT cùng năm', async () => {
    const e = await eligibility(hr, { awardTypeId: type.CSTD!, year: 2025 })
    expect(rowOf(e.rows, 'manager').eligible).toBe(true)
    expect(rowOf(e.rows, 'nv07').reasons).toEqual(['Chưa đạt danh hiệu Lao động tiên tiến cùng năm.'])
  })

  it('Gia đình Tân Cảng: chưa cấu hình tiêu chí; chỉ HR xem gợi ý', async () => {
    const e = await eligibility(hr, { awardTypeId: type.GD_TANCANG!, year: 2025 })
    expect(e.configured).toBe(false)
    await expect(eligibility(leader, { awardTypeId: type.LDTT!, year: 2025 })).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('nhập quyết định', () => {
  const decision = { decisionNo: '901/QĐ-TEST', decisionDate: today, awardLevel: 'Cấp cơ sở', amount: 2_000_000 }

  it('một quyết định nhiều người; nhân viên thấy trong hồ sơ', async () => {
    const r = await createAwardDecision(hr, { awardTypeId: type.LDTT!, periodYear: 2026, periodHalf: null, ...decision, employeeIds: [id.nv01!, id.nv07!] })
    expect(r.count).toBe(2)
    expect((await employeeAwards(nv01, id.nv01!)).some((a) => a.decisionNo === '901/QĐ-TEST' && a.period === 'Năm 2026')).toBe(true)
    expect(await db.notification.count({ where: { type: 'award.created', user: { employeeId: id.nv07 } } })).toBe(1)
  })

  it('nhập trùng danh hiệu cùng đợt bị báo, không ghi người nào', async () => {
    const before = await db.award.count()
    await expect(createAwardDecision(hr, { awardTypeId: type.LDTT!, periodYear: 2026, periodHalf: null, ...decision, decisionNo: '902/QĐ-TEST', employeeIds: [id.nv02!, id.nv07!] })).rejects.toThrow(/đã có danh hiệu Lao động tiên tiến/)
    expect(await db.award.count()).toBe(before)
    // Cùng danh hiệu, khác đợt → được
    await createAwardDecision(hr, { awardTypeId: type.KT_6T!, periodYear: 2026, periodHalf: 2, ...decision, decisionNo: '903/QĐ-TEST', employeeIds: [id.nv01!] })
  })

  it('danh hiệu 6 tháng bắt buộc chọn đợt; MANAGER/LEADER không ghi được', async () => {
    await expect(createAwardDecision(hr, { awardTypeId: type.KT_6T!, periodYear: 2027, periodHalf: null, ...decision, employeeIds: [id.nv02!] })).rejects.toBeInstanceOf(BusinessError)
    await expect(createAwardDecision(leader, { awardTypeId: type.LDTT!, periodYear: 2027, ...decision, employeeIds: [id.nv02!] })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(listAwards(manager, { page: 1 })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('dán mã NV và đọc mã từ Excel', async () => {
    const r = await resolveEmployeeCodes(hr, 'NV0007, nv0008\nNV9999')
    expect(r.employees.map((e) => e.code).sort()).toEqual(['NV0007', 'NV0008'])
    expect(r.unknown).toEqual(['NV9999'])
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('DS')
    ws.addRow(['Danh sách đề nghị khen thưởng'])
    ws.addRow(['STT', 'Họ tên', 'Mã NV'])
    ws.addRow([1, 'Nguyễn Văn An', 'NV0007'])
    ws.addRow([2, 'Không tồn tại', 'NV8888'])
    const fid = randomUUID()
    const key = `import/${today.slice(0, 4)}/${today.slice(5, 7)}/${fid}.xlsx`
    await storage.put(key, Buffer.from(await wb.xlsx.writeBuffer()))
    await db.file.create({ data: { id: fid, storageKey: key, originalName: 'ds.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', sizeBytes: 100, sha256: '0'.repeat(64), category: 'import', uploadedBy: hr.userId } })
    const x = await codesFromExcel(hr, fid)
    expect(x.employees.map((e) => e.code)).toEqual(['NV0007'])
    expect(x.unknown).toEqual(['NV8888'])
  })

  it('xóa bản ghi (ghi audit); danh sách lọc theo danh hiệu/năm', async () => {
    const list = await listAwards(hr, { typeId: type.LDTT, year: 2026, page: 1 })
    expect(list.total).toBe(2)
    expect(list.totalAmount).toBe(4_000_000)
    const a = list.rows.find((r) => r.employee.id === id.nv07)!
    await deleteAward(hr, a.id)
    expect(await db.auditLog.count({ where: { action: 'award.delete', entityId: a.id } })).toBe(1)
    expect((await listAwards(leader, { typeId: type.LDTT, year: 2026, page: 1 })).total).toBe(1)
  })
})
