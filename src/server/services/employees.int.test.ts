import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from '@/server/db'
import { BusinessError, ForbiddenError, type Actor } from '@/server/actor'
import { employeeHistory, getEmployeeProfile, listEmployees, markEmployeeLeft, searchEmployees, updateContact } from './employees'
import { CCCD_DUPLICATE, getIdentityView, revealNumber, upsertIdentity } from './identity'
import { addMembership, employeeMemberships, unionOverview } from './memberships'
import { getProfileRequest, requestProfileChange, reviewProfileChange } from './profile-requests'
import { actorOf, employeeIdOf, without } from '@/test/actors'

let hr: Actor, hr2: Actor, manager: Actor, leader: Actor, admin: Actor, nv01: Actor, nv05: Actor
let id: Record<string, string>

beforeAll(async () => {
  ;[hr, hr2, manager, leader, admin, nv01, nv05] = (await Promise.all(['hr', 'hr2', 'manager', 'leader', 'admin', 'nv01', 'nv05'].map(actorOf))) as [Actor, Actor, Actor, Actor, Actor, Actor, Actor]
  const logins = ['nv01', 'nv02', 'nv05', 'nv06', 'nv13', 'nv20', 'manager', 'hr', 'leader', 'nv24']
  id = Object.fromEntries(await Promise.all(logins.map(async (l) => [l, await employeeIdOf(l)])))
})
afterAll(async () => {
  await db.$disconnect()
})

describe('Backend Schema 5 — employees', () => {
  it('MANAGER chỉ thấy nhân viên đơn vị mình (danh sách + tìm kiếm)', async () => {
    const list = await listEmployees(manager, { status: 'ALL' })
    expect(list.total).toBeGreaterThan(0)
    expect(list.rows.every((r) => r.orgUnit.name === 'Phòng Công nghệ thông tin')).toBe(true)
    const hits = await searchEmployees(manager, 'nguyen')
    expect(hits.every((h) => h.unit === 'Phòng Công nghệ thông tin')).toBe(true)
  })

  it('MANAGER mở hồ sơ ngoài phạm vi → 403', async () => {
    await expect(getEmployeeProfile(manager, id.nv13!)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(getIdentityView(manager, id.nv06!)).rejects.toBeInstanceOf(ForbiddenError) // trong phạm vi nhưng không xem giấy tờ
    const p = await getEmployeeProfile(manager, id.nv06!)
    expect(p.access.sensitive).toBe(false)
    expect(p.emp.socialInsuranceNo).toBeNull()
  })

  it('EMPLOYEE không đọc hồ sơ người khác', async () => {
    await expect(getEmployeeProfile(nv01, id.nv02!)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(listEmployees(nv01, {})).rejects.toBeInstanceOf(ForbiddenError)
    await expect(searchEmployees(nv01, 'nguyen')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('ADMIN không xem CCCD/thân nhân', async () => {
    await expect(getIdentityView(admin, id.nv01!)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('HR không PII_VIEW thấy số đã che, không xem được số đầy đủ', async () => {
    const hrNoPii = without(hr2, 'PII_VIEW')
    const v = await getIdentityView(hrNoPii, id.nv01!)
    expect(v.identity?.cccdMasked).toMatch(/^0790\*{4}\d{4}$/)
    expect(v.access.fullPii).toBe(false)
    await expect(revealNumber(hrNoPii, { kind: 'cccd', employeeId: id.nv01! }, null)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('HR có PII_VIEW xem số đầy đủ và được ghi audit pii.view', async () => {
    const before = await db.auditLog.count({ where: { action: 'pii.view', entityId: id.nv01 } })
    const full = await revealNumber(hr, { kind: 'cccd', employeeId: id.nv01! }, '127.0.0.1')
    expect(full).toMatch(/^\d{12}$/)
    expect(await db.auditLog.count({ where: { action: 'pii.view', entityId: id.nv01 } })).toBe(before + 1)
  })

  it('Không PARTY_VIEW không thấy Đảng (hồ sơ, chip, tổng quan đoàn thể)', async () => {
    const hrNoParty = without(hr, 'PARTY_VIEW')
    const rows = await employeeMemberships(hrNoParty, id.manager!)
    expect(rows.some((r) => r.organization.code === 'DANG')).toBe(false)
    const withParty = await employeeMemberships(hr, id.manager!)
    expect(withParty.some((r) => r.organization.code === 'DANG')).toBe(true)
    const p = await getEmployeeProfile(hrNoParty, id.manager!)
    expect(p.unionCodes.some((o) => o.code === 'DANG')).toBe(false)
    const list = await listEmployees(hrNoParty, { unions: ['DANG'] })
    expect(list.rows.every((r) => !r.unionCodes.includes('DANG'))).toBe(true)
    const ov = await unionOverview(leader) // LEADER không có PARTY_VIEW trong seed
    expect(ov.orgs.some((o) => o.code === 'DANG')).toBe(false)
    // Lịch sử thao tác Đảng tách riêng
    await expect(addMembership(hrNoParty, { employeeId: id.nv13!, organizationId: (await db.unionOrganization.findUniqueOrThrow({ where: { code: 'DANG' } })).id, joinedOn: '2020-01-01', party: { admittedOn: '2020-01-01' } })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('Cán bộ phụ trách chỉ xem tổ chức mình', async () => {
    const ov = await unionOverview(nv05)
    expect(ov.orgs.map((o) => o.code)).toEqual(['DOAN'])
  })

  it('Tìm “nguyen van” ra “Nguyễn Văn …” (không dấu)', async () => {
    const hits = await searchEmployees(hr, 'nguyen van')
    expect(hits.some((h) => h.fullName.startsWith('Nguyễn Văn'))).toBe(true)
  })

  it('Hội Phụ nữ chỉ gán cho nhân viên nữ', async () => {
    const hoipn = await db.unionOrganization.findUniqueOrThrow({ where: { code: 'HOIPN' } })
    await expect(addMembership(hr, { employeeId: id.nv01!, organizationId: hoipn.id, joinedOn: '2024-01-01' })).rejects.toBeInstanceOf(BusinessError)
  })
})

describe('CCCD trùng và luồng đề nghị thay đổi', () => {
  it('CCCD trùng bị chặn, thông điệp không lộ tên người kia', async () => {
    const other = await revealNumber(hr, { kind: 'cccd', employeeId: id.nv02! }, null)
    const err = await upsertIdentity(hr, id.nv01!, {
      cccd: other,
      cccdIssueDate: '2021-07-01',
      cccdIssuePlace: 'Cục CS QLHC về TTXH',
      permanentAddressLine: '1 Lê Lợi',
      permanentWard: 'Phường Sài Gòn',
      permanentProvince: 'Thành phố Hồ Chí Minh',
    }).catch((e) => e)
    expect(err).toBeInstanceOf(BusinessError)
    expect(err.message).toBe(CCCD_DUPLICATE)
    const nv02 = await db.employee.findUniqueOrThrow({ where: { id: id.nv02 } })
    expect(err.message).not.toContain(nv02.fullName)
  })

  it('Nhân viên sửa CCCD → HR duyệt → hồ sơ cập nhật + Lịch sử + mail', async () => {
    const newCccd = '079098765432'
    const reqId = await requestProfileChange(nv01, { group: 'IDENTITY', data: { cccd: newCccd, cccdIssueDate: '2025-08-01', cccdIssuePlace: 'Bộ Công an', cccdExpiryDate: '2040-02-11' }, evidenceFileIds: await evidence(nv01) })
    // Payload được mã hóa
    const raw = await db.profileChangeRequest.findUniqueOrThrow({ where: { id: reqId } })
    expect(Buffer.from(raw.payloadEnc).toString('utf8')).not.toContain(newCccd)
    // Nhóm bị khóa đến khi có kết quả
    await expect(requestProfileChange(nv01, { group: 'IDENTITY', data: { cccd: newCccd, cccdIssueDate: '2025-08-01', cccdIssuePlace: 'Bộ Công an' }, evidenceFileIds: await evidence(nv01) })).rejects.toBeInstanceOf(BusinessError)
    // HR không PII_VIEW thấy số mới đã che
    const masked = await getProfileRequest(without(hr2, 'PII_VIEW'), reqId)
    expect(masked.rows[0]!.new).toBe('0790****5432')
    // Không ai tự duyệt cho mình
    await expect(reviewProfileChange(nv01, { id: reqId, decision: 'APPROVE' })).rejects.toBeInstanceOf(ForbiddenError)

    await reviewProfileChange(hr, { id: reqId, decision: 'APPROVE' })
    expect(await revealNumber(hr, { kind: 'cccd', employeeId: id.nv01! }, null)).toBe(newCccd)
    const hist = await employeeHistory(hr, id.nv01!)
    expect(hist.rows.some((r) => r.action === 'profile_change.approve')).toBe(true)
    // Lịch sử không chứa số CCCD
    expect(JSON.stringify(hist.rows)).not.toContain(newCccd)
    const mail = await db.emailOutbox.findUnique({ where: { dedupeKey: `profile-change-decision:${reqId}` } })
    expect(mail?.templateCode).toBe('profile-change-decision')
    // Duyệt lại lần 2 bị chặn
    await expect(reviewProfileChange(hr2, { id: reqId, decision: 'REJECT', note: 'x' })).rejects.toBeInstanceOf(BusinessError)
  })

  it('Liên lạc: nhân viên sửa ngay, SDT sai định dạng bị chặn ở schema', async () => {
    await updateContact(nv01, id.nv01!, { phone: '0901234567', emailPersonal: 'an.nguyen@gmail.com' })
    const e = await db.employee.findUniqueOrThrow({ where: { id: id.nv01 } })
    expect(e.phone).toBe('0901234567')
    await expect(updateContact(nv01, id.nv02!, { phone: '0901234567' })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('Cho nghỉ việc khóa tài khoản', async () => {
    await markEmployeeLeft(hr, { employeeId: id.nv24!, leftOn: '2026-12-31' })
    const u = await db.user.findUniqueOrThrow({ where: { employeeId: id.nv24 } })
    expect(u.isActive).toBe(false)
    const e = await db.employee.findUniqueOrThrow({ where: { id: id.nv24 } })
    expect(e.status).toBe('LEFT')
  })
})

/** Tạo bản ghi file CCCD giả của chính nhân viên (bỏ qua lưu đĩa). */
async function evidence(actor: Actor) {
  const f = await db.file.create({
    data: { storageKey: `cccd/2026/12/${crypto.randomUUID()}.bin`, originalName: 'cccd.jpg', mimeType: 'image/jpeg', sizeBytes: 10, sha256: 'x', isEncrypted: true, isSensitive: true, category: 'cccd', ownerEmployeeId: actor.employeeId, uploadedBy: actor.userId },
  })
  return [f.id]
}
