import { beforeAll, describe, expect, it } from 'vitest'
import { db } from '@/server/db'
import { BusinessError, ForbiddenError, type Actor } from '@/server/actor'
import { saveRuleSetSchema } from '@/lib/schemas/rules'
import { awardTypeSchema } from '@/lib/schemas/catalog'
import { getRulesAt, listRuleSets, saveRuleSet } from './rules'
import { deleteCatalogItem, listCatalogs, upsertAwardType, upsertCountry, upsertUnionOrg } from './catalogs'
import { auditCsv, listAuditLogs } from './audit-log'
import { dashboardInsights, hrAttention, lateTrend, ratingByUnit, ratingTrend, sendHrDigest } from './insights'
import { lateExportRows, makeupExportRows } from './reports'
import { exportEmployees } from './employees'
import { employeeMemberships } from './memberships'
import { actorOf, employeeIdOf, without } from '@/test/actors'
import { addDaysKey, addMonthsKey, todayKey } from '@/lib/time'

/** Phase 10 — Báo cáo và quản trị (PRD 5.9–5.10, App Flow 6–8, Backend Schema 6.3). */
const today = todayKey()
let admin: Actor, hr: Actor, leader: Actor, manager: Actor, nv01: Actor

beforeAll(async () => {
  ;[admin, hr, leader, manager, nv01] = (await Promise.all(['admin', 'hr', 'leader', 'manager', 'nv01'].map(actorOf))) as [Actor, Actor, Actor, Actor, Actor]
})

describe('quy tắc theo phiên bản (/admin/rules)', () => {
  it('đổi ngưỡng mức 1 từ 3 lên 4: hiệu lực từ ngày chọn, tháng cũ giữ nguyên', async () => {
    const current = await getRulesAt(today)
    expect(current.warningLevels[0]?.minCounted).toBe(3)
    const from = `${addMonthsKey(today, 1).slice(0, 7)}-01`
    const config = { ...current, warningLevels: current.warningLevels.map((l) => (l.level === 1 ? { ...l, minCounted: 4 } : l)) as typeof current.warningLevels }
    const parsed = saveRuleSetSchema.parse({ effectiveFrom: from, config })
    const r = await saveRuleSet(admin, parsed)
    expect(r.changed).toEqual(['warningLevels'])
    expect((await getRulesAt(from)).warningLevels[0]?.minCounted).toBe(4)
    expect((await getRulesAt(addDaysKey(from, -1))).warningLevels[0]?.minCounted).toBe(3)
    expect((await getRulesAt(`${today.slice(0, 7)}-01`)).warningLevels[0]?.minCounted).toBe(3)
    const versions = await listRuleSets(admin)
    expect(versions[0]).toMatchObject({ effectiveFrom: from, state: 'FUTURE', changed: ['warningLevels'] })
    expect(versions.some((v) => v.state === 'CURRENT')).toBe(true)
    const log = await db.auditLog.findFirst({ where: { action: 'rules.create', entityId: r.id } })
    expect(log?.before).toMatchObject({ warningLevels: [{ level: 1, minCounted: 3 }, expect.anything(), expect.anything()] })
    // Lưu lại cùng ngày → ghi đè phiên bản chưa hiệu lực, không tạo bản mới
    const again = await saveRuleSet(admin, saveRuleSetSchema.parse({ effectiveFrom: from, config: { ...config, email: { ratePerMinute: 40 } } }))
    expect(again.id).toBe(r.id)
    expect((await listRuleSets(admin)).length).toBe(versions.length)
    await db.ruleSet.delete({ where: { id: r.id } })
  })

  it('không cho hiệu lực ngược, không cho ngưỡng mức 2 ≤ mức 1, chỉ ADMIN', async () => {
    const current = await getRulesAt(today)
    await expect(saveRuleSet(admin, { effectiveFrom: addDaysKey(today, -1), config: current })).rejects.toBeInstanceOf(BusinessError)
    const bad = saveRuleSetSchema.safeParse({ effectiveFrom: today, config: { ...current, warningLevels: [{ level: 1, minCounted: 5 }, { level: 2, minCounted: 5 }, { level: 3, consecutiveMonthsAtLevel2: 2 }] } })
    expect(bad.success).toBe(false)
    expect(bad.error?.issues.map((i) => i.path.join('.'))).toContain('config.warningLevels.1.minCounted')
    await expect(saveRuleSet(hr, { effectiveFrom: addDaysKey(today, 1), config: current })).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('danh mục (/admin/catalogs)', () => {
  it('quốc gia: thêm, xóa được khi chưa dùng; đã dùng thì chỉ ẩn', async () => {
    await upsertCountry(admin, { code: 'ZZ', nameVi: 'Quốc gia thử', isActive: true, isNew: true })
    await expect(upsertCountry(admin, { code: 'ZZ', nameVi: 'Trùng', isActive: true, isNew: true })).rejects.toBeInstanceOf(BusinessError)
    await deleteCatalogItem(admin, 'countries', 'ZZ')
    expect(await db.country.findUnique({ where: { code: 'ZZ' } })).toBeNull()
    await expect(deleteCatalogItem(admin, 'countries', 'JP')).rejects.toThrow(/hãy ẩn/)
    const cat = await listCatalogs(admin)
    expect(cat.countries.find((c) => c.code === 'JP')!.used).toBeGreaterThan(0)
  })

  it('tổ chức đoàn thể: không đổi mã/loại Đảng; giới hạn giới tính kiểm tra thành viên hiện có', async () => {
    const cd = await db.unionOrganization.findUniqueOrThrow({ where: { code: 'CONGDOAN' } })
    const base = { id: cd.id, code: cd.code, name: cd.name, isParty: cd.isParty, genderRestriction: null, maxAgeYears: cd.maxAgeYears, sortOrder: cd.sortOrder, isActive: true }
    await expect(upsertUnionOrg(admin, { ...base, isParty: true })).rejects.toThrow(/Không đổi được mã/)
    await expect(upsertUnionOrg(admin, { ...base, genderRestriction: 'FEMALE' })).rejects.toThrow(/thành viên đang sinh hoạt/)
    await upsertUnionOrg(admin, { ...base, name: 'Công đoàn cơ sở' })
    expect((await db.unionOrganization.findUniqueOrThrow({ where: { id: cd.id } })).name).toBe('Công đoàn cơ sở')
    await upsertUnionOrg(admin, base)
  })

  it('danh hiệu: sửa tiêu chí gợi ý, bỏ tiêu chí → “chưa cấu hình”; đã dùng thì không đổi chu kỳ', async () => {
    const t = await db.awardType.findUniqueOrThrow({ where: { code: 'GD_TANCANG' } })
    const input = awardTypeSchema.parse({ id: t.id, code: t.code, name: t.name, cycle: t.cycle, target: t.target, requiresAwardTypeId: null, eligibilityRule: { window: 'YEAR', requireAllMonthsRated: true, maxCountC: 0, minCountA: 10 }, sortOrder: t.sortOrder, isActive: true })
    await upsertAwardType(admin, input)
    expect((await db.awardType.findUniqueOrThrow({ where: { id: t.id } })).eligibilityRule).toEqual({ window: 'YEAR', requireAllMonthsRated: true, maxCountC: 0, minCountA: 10 })
    await upsertAwardType(admin, { ...input, eligibilityRule: null })
    expect((await db.awardType.findUniqueOrThrow({ where: { id: t.id } })).eligibilityRule).toBeNull()
    await expect(upsertAwardType(admin, { ...input, cycle: 'ADHOC', eligibilityRule: null })).rejects.toThrow(/không đổi được mã và chu kỳ/)
    expect(awardTypeSchema.safeParse({ ...input, cycle: 'YEAR', eligibilityRule: { window: 'HALF_YEAR_1', requireAllMonthsRated: true } }).success).toBe(false)
  })
})

describe('nhật ký kiểm toán (/admin/audit-log)', () => {
  it('ADMIN xem mọi sự kiện; HR chỉ sự kiện nghiệp vụ; xuất CSV có BOM và ghi nhật ký', async () => {
    await db.auditLog.create({ data: { actorUserId: admin.userId, action: 'auth.login', entityType: 'user', entityId: admin.userId } })
    const all = await listAuditLogs(admin, { module: 'auth' })
    expect(all.total).toBeGreaterThan(0)
    const hrView = await listAuditLogs(hr, { module: 'auth' })
    expect(hrView.total).toBe(0)
    expect(hrView.modules).not.toContain('auth')
    expect(hrView.modules).not.toContain('rules')
    const csv = await auditCsv(hr, { module: 'trip' })
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.split('\r\n')[0]).toContain('Thời gian,Người thực hiện')
    expect(await db.auditLog.count({ where: { action: 'export.audit_log', actorUserId: hr.userId } })).toBeGreaterThan(0)
    await expect(listAuditLogs(nv01, {})).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('xem thông tin Đảng viên được ghi nhật ký party.view', async () => {
    const before = await db.auditLog.count({ where: { action: 'party.view' } })
    await employeeMemberships(hr, await employeeIdOf('nv13'))
    expect(await db.auditLog.count({ where: { action: 'party.view' } })).toBe(before + 1)
    await employeeMemberships(without(hr, 'PARTY_VIEW'), await employeeIdOf('nv13'))
    expect(await db.auditLog.count({ where: { action: 'party.view' } })).toBe(before + 1)
  })
})

describe('dashboard HR/LEADER và digest', () => {
  // Không phụ thuộc thứ tự file: trips.int.test có thể đã nộp báo cáo chuyến 188 → đưa về trạng thái seed (đã về, chưa báo cáo)
  beforeAll(async () => {
    const t = await db.overseasTrip.findFirstOrThrow({ where: { decisionNo: '188/QĐ-TCT' }, select: { id: true } })
    await db.tripMember.updateMany({ where: { tripId: t.id }, data: { reportFileId: null, reportSummary: null, reportSubmittedAt: null } })
    await db.overseasTrip.update({ where: { id: t.id }, data: { status: 'RETURNED' } })
    // trips.int.test có thể đã thay hộ chiếu sắp hết hạn của nv13 bằng hộ chiếu mới → đưa hộ chiếu seed (còn 5 tháng) về làm hộ chiếu hiện tại
    const nv13 = await employeeIdOf('nv13')
    const seedPassport = await db.passport.findFirstOrThrow({ where: { employeeId: nv13, numberLast4: '4572' }, select: { id: true } })
    await db.passport.updateMany({ where: { employeeId: nv13, isCurrent: true }, data: { isCurrent: false } })
    await db.passport.update({ where: { id: seedPassport.id }, data: { isCurrent: true, expiresOn: new Date(`${addMonthsKey(todayKey(), 5)}T00:00:00Z`) } })
  })

  it('“Cần chú ý”: báo cáo công tác quá hạn, hộ chiếu; mục Đảng viên dự bị chỉ với party.view', async () => {
    const items = await hrAttention(hr)
    expect(items.find((i) => i.key === 'trip-report')?.rows.map((r) => r.name)).toContain('Chuyến 188/QĐ-TCT')
    expect(items.find((i) => i.key === 'passport')?.count).toBeGreaterThan(0)
    expect(items.some((i) => i.key === 'probation')).toBe(true)
    expect((await hrAttention(without(hr, 'PARTY_VIEW'))).some((i) => i.key === 'probation')).toBe(false)
    expect(await hrAttention(leader)).toEqual([])
  })

  it('biểu đồ: A/B/C ≤ 6 kỳ đã chốt, theo bộ phận sắp theo tỷ lệ C, lượt trễ 12 tháng', async () => {
    const trend = await ratingTrend()
    expect(trend.length).toBeLessThanOrEqual(6)
    expect(trend.every((m, i) => i === 0 || m.month > trend[i - 1]!.month)).toBe(true)
    const by = await ratingByUnit()
    const shareC = by!.units.map((u) => u.C / (u.A + u.B + u.C))
    expect(shareC).toEqual([...shareC].sort((a, b) => b - a))
    const late = await lateTrend(today)
    expect(late).toHaveLength(12)
    expect(late.at(-1)?.month).toBe(today.slice(0, 7))
    expect((await dashboardInsights(leader))?.leader.active).toBeGreaterThan(0)
    expect(await dashboardInsights(manager)).toBeNull()
  })

  it('daily-hr-digest: mỗi HR một mail/ngày', async () => {
    const first = await sendHrDigest(today)
    expect(first).toBeGreaterThan(0)
    expect(await sendHrDigest(today)).toBe(0)
    const mail = await db.emailOutbox.findFirst({ where: { templateCode: 'daily-hr-digest' }, orderBy: { createdAt: 'desc' } })
    expect((mail?.data as { chi_tiet: string }).chi_tiet).toMatch(/Báo cáo công tác quá hạn\|\d+/)
  })
})

describe('báo cáo Excel', () => {
  it('đi trễ: quản lý chỉ thấy đơn vị mình; HR toàn bộ; ghi audit', async () => {
    const month = today.slice(0, 7)
    const all = await lateExportRows(hr, { month })
    const mine = await lateExportRows(manager, { month })
    expect(all.rows.length).toBeGreaterThanOrEqual(mine.rows.length)
    expect(new Set(mine.rows.map((r) => r.employee.orgUnit.name)).size).toBeLessThanOrEqual(new Set(all.rows.map((r) => r.employee.orgUnit.name)).size)
    expect(all.summary.reduce((s, x) => s + x.count + x.cancelled, 0)).toBe(all.rows.length)
    expect(await db.auditLog.count({ where: { action: 'export.late' } })).toBeGreaterThan(0)
    await makeupExportRows(hr, { month })
    expect(await db.auditLog.count({ where: { action: 'export.makeup' } })).toBeGreaterThan(0)
  })

  it('nhân sự: CCCD/địa chỉ chỉ xuất khi HR có pii.view', async () => {
    const withPii = await exportEmployees(hr, {})
    expect(withPii.pii).toBe(true)
    expect(withPii.rows.some((r) => r.cccd && /^\d{12}$/.test(r.cccd))).toBe(true)
    const noPii = await exportEmployees(without(hr, 'PII_VIEW'), {})
    expect(noPii.pii).toBe(false)
    expect(noPii.rows.every((r) => r.cccd === null && r.permanentAddress === null)).toBe(true)
    expect((await exportEmployees(leader, {})).rows.every((r) => r.cccd === null)).toBe(true)
  })
})
