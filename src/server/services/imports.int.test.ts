import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { db } from '@/server/db'
import type { Actor } from '@/server/actor'
import { saveUpload } from './files'
import { buildMembershipTemplate, importMemberships, previewMembershipImport } from './membership-import'
import { buildLeaveTemplate, importLeaves, previewLeaveImport } from './leave-import'
import { actorOf, employeeIdOf, without } from '@/test/actors'
import { dateKeyOfDbDate, fmtDateKey } from '@/lib/time'

let hr: Actor

/** Điền file mẫu từ dòng 2 (ghi đè dòng ví dụ) rồi lưu như file HR tải lên. */
async function upload(actor: Actor, template: Buffer, rows: (string | null)[][]) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(template as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]!
  ws.spliceRows(2, 1)
  rows.forEach((r, i) => r.forEach((v, j) => (ws.getCell(i + 2, j + 1).value = v)))
  const data = Buffer.from(await wb.xlsx.writeBuffer())
  return (await saveUpload(actor, { category: 'import', name: 'nhap.xlsx', data, ownerEmployeeId: null })).id
}

beforeAll(async () => {
  hr = await actorOf('hr')
})
afterAll(async () => {
  await db.$disconnect()
})

describe('Nhập đoàn thể từ Excel (PRD 8.2)', () => {
  const rows = [
    ['NV0027', 'DOAN', '01/03/2015', 'Chi đoàn 1', 'Bí thư chi đoàn', null, null, null, null],
    ['NV0027', 'HOIPN', '01/03/2015', null, null, null, null, null, null],
    ['NV0029', 'DANG', null, 'Chi bộ 2', null, null, '03/02/2018', '03/02/2019', 'DV12345'],
    ['NV0029', 'CONGDOAN', '01/01/2016', null, null, null, null, null, null],
    ['NV9999', 'DOAN', '01/01/2016', null, null, null, null, null, null],
    ['NV0027', 'doan', '01/03/2015', null, null, null, null, null, null],
    ['NV0029', 'DOAN', '31/02/2020', null, null, null, null, null, null],
    ['NV0029', 'DOAN', '01/01/2020', null, null, null, '01/01/2020', null, null],
  ]

  it('xem trước báo lỗi theo dòng, bỏ qua người đã là thành viên', async () => {
    const fileId = await upload(hr, await buildMembershipTemplate(hr), rows)
    const p = await previewMembershipImport(hr, fileId)
    const by = new Map(p.rows.map((r) => [r.row, r]))
    expect(p.total).toBe(8)
    expect(by.get(2)!.action).toBe('create')
    expect(by.get(3)!.errors.join()).toMatch(/chỉ gồm nhân viên nữ/)
    expect(by.get(4)!.action).toBe('create')
    expect(by.get(5)!.action).toBe('skip')
    expect(by.get(6)!.errors.join()).toMatch(/Không có nhân viên mã NV9999/)
    expect(by.get(7)!.errors.join()).toMatch(/Trùng với dòng 2/)
    expect(by.get(8)!.errors.join()).toMatch(/ngày không hợp lệ/)
    expect(by.get(9)!.errors.join()).toMatch(/Chỉ ghi Ngày vào Đảng/)
    expect([p.creates, p.skips, p.errors]).toEqual([2, 1, 5])
  })

  it('HR không có quyền xem Đảng viên không nhập được tổ chức Đảng', async () => {
    const hrNoParty = without(hr, 'PARTY_VIEW')
    const fileId = await upload(hrNoParty, await buildMembershipTemplate(hrNoParty), [rows[2]!])
    const p = await previewMembershipImport(hrNoParty, fileId)
    expect(p.rows[0]!.errors.join()).toMatch(/Không có quyền nhập thông tin Đảng viên/)
  })

  it('nhập dòng hợp lệ (Đảng viên mã hóa số thẻ, ghi audit); nhập lại cùng file không tạo trùng', async () => {
    const fileId = await upload(hr, await buildMembershipTemplate(hr), rows)
    const r = await importMemberships(hr, fileId)
    expect([r.created, r.skipped, r.failed]).toEqual([2, 1, 5])
    expect(r.errorFileId).toBeTruthy()
    const nv23 = await employeeIdOf('nv23')
    const party = await db.membership.findFirstOrThrow({ where: { employeeId: nv23, organization: { code: 'DANG' }, status: 'ACTIVE' }, include: { partyDetails: true } })
    expect(dateKeyOfDbDate(party.joinedOn)).toBe('2018-02-03') // để trống → lấy ngày vào Đảng
    expect(dateKeyOfDbDate(party.partyDetails!.officialOn!)).toBe('2019-02-03')
    expect(Buffer.from(party.partyDetails!.cardNoEnc!).toString()).not.toContain('DV12345')
    const doan = await db.membership.findFirstOrThrow({ where: { employeeId: await employeeIdOf('nv21'), organization: { code: 'DOAN' } } })
    expect([doan.cellName, doan.positionTitle]).toEqual(['Chi đoàn 1', 'Bí thư chi đoàn'])
    expect(await db.auditLog.count({ where: { action: 'membership.import', entityId: fileId } })).toBe(1)
    const log = await db.auditLog.findFirstOrThrow({ where: { action: 'membership.add', entityType: 'employee_party', entityId: nv23 }, orderBy: { createdAt: 'desc' } })
    expect(JSON.stringify(log.after)).not.toContain('DV12345')

    const again = await importMemberships(hr, await upload(hr, await buildMembershipTemplate(hr), rows))
    expect([again.created, again.skipped]).toEqual([0, 3])
  })
})

describe('Nhập nghỉ có phép từ Excel (App Flow 6)', () => {
  it('tạo khoảng nghỉ, hủy lượt trễ trùng ngày, báo lỗi theo dòng; nhập lại bỏ qua', async () => {
    const nv18 = await employeeIdOf('nv18')
    const late = await db.lateIncident.findFirstOrThrow({ where: { employeeId: nv18, status: 'PENDING' }, orderBy: { workDate: 'asc' } })
    const lateDay = fmtDateKey(dateKeyOfDbDate(late.workDate))
    const rows = [
      ['NV0024', lateDay, null, null, 'Phép năm', 'Nhập từ sổ phép'],
      ['NV0024', lateDay, null, null, 'Phép năm', null],
      ['NV0023', '15/01/2027', '15/01/2027', 'Sáng', 'ốm đau', null],
      ['NV0023', '10/01/2027', '12/01/2027', 'Sáng', 'Phép năm', null],
      ['NV0023', '01/01/2027', null, null, 'Du lịch', null],
      ['NV9999', '01/01/2027', null, null, 'Phép năm', null],
      ['NV0023', '20/01/2027', '18/01/2027', null, 'Phép năm', null],
    ]
    const tpl = await buildLeaveTemplate()
    const p = await previewLeaveImport(hr, await upload(hr, tpl, rows))
    const by = new Map(p.rows.map((r) => [r.row, r]))
    expect(by.get(2)!.action).toBe('create')
    expect(by.get(3)!.errors.join()).toMatch(/Trùng ngày với dòng 2/)
    expect(by.get(4)!.action).toBe('create')
    expect(by.get(4)!.detail).toContain('Ốm đau')
    expect(by.get(5)!.errors.join()).toMatch(/nửa ngày chỉ áp dụng cho một ngày/)
    expect(by.get(6)!.errors.join()).toMatch(/không có trong danh mục/)
    expect(by.get(7)!.errors.join()).toMatch(/Không có nhân viên/)
    expect(by.get(8)!.errors.join()).toMatch(/Đến ngày phải sau/)

    const r = await importLeaves(hr, await upload(hr, tpl, rows))
    expect([r.created, r.failed, r.cancelled]).toEqual([2, 5, 1])
    expect((await db.lateIncident.findUniqueOrThrow({ where: { id: late.id } })).status).toBe('CANCELLED')
    const half = await db.leave.findFirstOrThrow({ where: { employee: { code: 'NV0023' }, fromDate: new Date('2027-01-15') } })
    expect([half.part, half.leaveType]).toEqual(['AM', 'Ốm đau'])

    const again = await importLeaves(hr, await upload(hr, tpl, [rows[0]!, rows[2]!]))
    expect([again.created, again.skipped, again.failed]).toEqual([0, 2, 0])
  })
})
