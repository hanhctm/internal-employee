import { db, type Tx } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, employeeReadWhere, hasPermission, hasRole, type Actor } from '@/server/actor'
import { createUser } from '@/server/services/accounts'
import { decrypt } from '@/server/crypto'
import { addDaysKey, dateKeyOfDbDate, dbDate, todayKey } from '@/lib/time'
import { unaccent } from '@/lib/text'
import type { ContactInput, EmployeeInput } from '@/lib/schemas/employees'

export const PAGE_SIZE = 20
export const CCCD_EXPIRY_WARN_DAYS = 60

/** Quyền của người xem với 1 hồ sơ (Backend Schema 5). */
export type EmployeeAccess = {
  self: boolean
  hr: boolean
  /** Đọc hồ sơ cơ bản + liên lạc */
  canRead: boolean
  /** HR sửa trực tiếp (không áp dụng cho hồ sơ của chính mình — phải qua duyệt) */
  canEdit: boolean
  /** Thấy tab Giấy tờ & địa chỉ, Thân nhân (số đã che) */
  sensitive: boolean
  /** Xem số đầy đủ (có audit) */
  fullPii: boolean
  /** Thấy thông tin Đảng */
  party: boolean
  /** Thấy đoàn thể (trừ Đảng) */
  memberships: boolean
}

export function accessFor(actor: Actor, emp: { id: string; orgUnit: { path: string } }): EmployeeAccess {
  const self = actor.employeeId === emp.id
  const hr = hasRole(actor, 'HR')
  const leader = hasRole(actor, 'LEADER')
  const inScope = !self && actor.managedUnitPaths.some((p) => emp.orgUnit.path.startsWith(p))
  const canRead = self || hr || leader || inScope
  return {
    self,
    hr,
    canRead,
    canEdit: hr && !self,
    sensitive: self || hr,
    fullPii: self || (hr && hasPermission(actor, 'PII_VIEW')),
    party: self || (hasPermission(actor, 'PARTY_VIEW') && (hr || leader)),
    memberships: canRead,
  }
}

/** Nạp nhân viên + quyền; ném 404/403. */
export async function loadEmployeeAccess(actor: Actor, id: string) {
  const emp = await db.employee.findUnique({ where: { id }, select: { id: true, fullName: true, code: true, gender: true, dob: true, status: true, orgUnit: { select: { path: true } } } })
  if (!emp) throw new NotFoundError('Không tìm thấy nhân viên.')
  const access = accessFor(actor, emp)
  if (!access.canRead) throw new ForbiddenError()
  return { emp, access }
}

export type EmployeeFilter = {
  q?: string
  unit?: string
  unions?: string[]
  unionMode?: 'and' | 'or'
  status?: 'ACTIVE' | 'LEFT' | 'ALL'
  gender?: 'MALE' | 'FEMALE'
  missing?: boolean
  page?: number
}

/** Điều kiện “hồ sơ thiếu trường bắt buộc” (PRD 5.2.1): chưa có CCCD/địa chỉ thường trú hoặc mã BHXH. */
const MISSING_WHERE = { OR: [{ identity: { is: null } }, { socialInsuranceNo: null }] }

async function filterWhere(actor: Actor, f: EmployeeFilter) {
  const and: object[] = [employeeReadWhere(actor)]
  const status = f.status ?? 'ACTIVE'
  if (status !== 'ALL') and.push({ status })
  if (f.q && f.q.trim().length) and.push({ searchText: { contains: unaccent(f.q) } })
  if (f.unit) {
    const u = await db.orgUnit.findUnique({ where: { id: f.unit }, select: { path: true } })
    if (u) and.push({ orgUnit: { path: { startsWith: u.path } } })
  }
  if (f.gender) and.push({ gender: f.gender })
  if (f.missing) and.push(MISSING_WHERE)
  // Đảng chỉ lọc được khi có PARTY_VIEW; không có quyền thì bỏ qua điều kiện đó
  const codes = (f.unions ?? []).filter((c) => c !== 'DANG' || canSeeParty(actor))
  if (codes.length) {
    const conds = codes.map((code) => ({ memberships: { some: { status: 'ACTIVE' as const, organization: { code } } } }))
    and.push(f.unionMode === 'or' ? { OR: conds } : { AND: conds })
  }
  return { AND: and }
}

/** Người xem danh sách thấy được chip/bộ lọc Đảng viên. */
export function canSeeParty(actor: Actor) {
  return hasPermission(actor, 'PARTY_VIEW') && hasRole(actor, 'HR', 'LEADER')
}

export async function listEmployees(actor: Actor, f: EmployeeFilter) {
  assertRole(actor, 'HR', 'LEADER', 'MANAGER')
  const where = await filterWhere(actor, f)
  const page = Math.max(1, f.page ?? 1)
  const party = canSeeParty(actor)
  const [total, rows] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({
      where,
      orderBy: [{ orgUnit: { sortOrder: 'asc' } }, { code: 'asc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        code: true,
        fullName: true,
        position: true,
        phone: true,
        status: true,
        gender: true,
        avatarFileId: true,
        socialInsuranceNo: true,
        orgUnit: { select: { name: true } },
        identity: { select: { employeeId: true } },
        memberships: { where: { status: 'ACTIVE', ...(party ? {} : { organization: { isParty: false } }) }, select: { organization: { select: { code: true, sortOrder: true } } } },
      },
    }),
  ])
  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    rows: rows.map((r) => ({
      ...r,
      unionCodes: r.memberships.sort((a, b) => a.organization.sortOrder - b.organization.sortOrder).map((m) => m.organization.code),
      missing: !r.identity || !r.socialInsuranceNo,
    })),
  }
}

/** Toàn bộ dòng theo bộ lọc (xuất Excel). */
export async function exportEmployees(actor: Actor, f: EmployeeFilter) {
  assertRole(actor, 'HR', 'LEADER', 'MANAGER')
  const where = await filterWhere(actor, f)
  const party = canSeeParty(actor)
  // Trường nhạy cảm (CCCD, địa chỉ thường trú) chỉ xuất khi HR có pii.view (Phase 10)
  const pii = hasRole(actor, 'HR') && hasPermission(actor, 'PII_VIEW')
  const rows = await db.employee.findMany({
    where,
    orderBy: [{ orgUnit: { sortOrder: 'asc' } }, { code: 'asc' }],
    select: {
      code: true,
      fullName: true,
      dob: true,
      gender: true,
      position: true,
      phone: true,
      emailWork: true,
      hireDate: true,
      status: true,
      leftOn: true,
      orgUnit: { select: { name: true } },
      socialInsuranceNo: true,
      identity: { select: { cccdEnc: true, cccdIssueDate: true, cccdIssuePlace: true, permanentAddressLine: true, permanentWard: true, permanentProvince: true } },
      memberships: { where: { status: 'ACTIVE', ...(party ? {} : { organization: { isParty: false } }) }, select: { organization: { select: { code: true, name: true } } } },
    },
  })
  await audit(actor, 'export.employees', { type: 'report' }, { after: { count: rows.length, pii, filter: { ...f, page: undefined } } })
  return {
    pii,
    rows: rows.map(({ identity, ...r }) => ({
      ...r,
      cccd: pii && identity ? decrypt(identity.cccdEnc) : null,
      cccdIssueDate: pii ? (identity?.cccdIssueDate ?? null) : null,
      cccdIssuePlace: pii ? (identity?.cccdIssuePlace ?? null) : null,
      permanentAddress: pii && identity ? [identity.permanentAddressLine, identity.permanentWard, identity.permanentProvince].join(', ') : null,
    })),
  }
}

/** Trường bắt buộc còn thiếu + cảnh báo CCCD (FR-1.6). */
export function profileWarnings(
  emp: { phone: string | null; emailPersonal: string | null; socialInsuranceNo: string | null },
  identity: { cccdExpiryDate: Date | null } | null,
  today = todayKey(),
) {
  const missing: string[] = []
  if (!emp.phone) missing.push('Số điện thoại')
  if (!identity) missing.push('CCCD và địa chỉ thường trú')
  if (!emp.socialInsuranceNo) missing.push('Mã số BHXH')
  let cccdExpiring: string | null = null
  if (identity?.cccdExpiryDate) {
    const exp = dateKeyOfDbDate(identity.cccdExpiryDate)
    if (exp <= addDaysKey(today, CCCD_EXPIRY_WARN_DAYS)) cccdExpiring = exp
  }
  return { missing, cccdExpiring, cccdExpired: cccdExpiring !== null && cccdExpiring < today }
}

/** Dữ liệu đầu trang + tab Thông tin. */
export async function getEmployeeProfile(actor: Actor, id: string) {
  const { access } = await loadEmployeeAccess(actor, id)
  const emp = await db.employee.findUniqueOrThrow({
    where: { id },
    include: {
      orgUnit: { select: { id: true, name: true, code: true } },
      identity: { select: { cccdExpiryDate: true } },
      user: { select: { id: true, email: true, isActive: true, _count: { select: { accounts: true } } } },
      memberships: {
        where: { status: 'ACTIVE', ...(access.party ? {} : { organization: { isParty: false } }) },
        select: { organization: { select: { code: true, name: true, sortOrder: true } } },
      },
      lateWarnings: { where: { month: dbDate(todayKey().slice(0, 8) + '01') }, select: { level: true }, orderBy: { level: 'desc' }, take: 1 },
    },
  })
  const warnings = profileWarnings(emp, emp.identity)
  return {
    access,
    emp: {
      ...emp,
      // MANAGER không thấy trường bảo hiểm (nhạy cảm)
      socialInsuranceNo: access.sensitive ? emp.socialInsuranceNo : null,
      healthFacility: access.sensitive ? emp.healthFacility : null,
    },
    unionCodes: emp.memberships.sort((a, b) => a.organization.sortOrder - b.organization.sortOrder).map((m) => m.organization),
    warnings: access.sensitive ? warnings : { missing: [], cccdExpiring: null, cccdExpired: false },
    lateWarningLevel: emp.lateWarnings[0]?.level ?? null,
  }
}

// ───────────── Ghi ─────────────

const EMP_KEYS = [
  'code',
  'attendanceCode',
  'fullName',
  'dob',
  'gender',
  'orgUnitId',
  'position',
  'phone',
  'phoneSecondary',
  'emailWork',
  'emailPersonal',
  'emergencyContactName',
  'emergencyContactPhone',
  'hireDate',
  'socialInsuranceNo',
  'healthFacility',
  'avatarFileId',
] as const

function plain(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return v ?? null
}

/** So sánh 2 bản ghi, trả về các trường thay đổi (cho tab Lịch sử). */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>, keys: readonly string[]) {
  const b: Record<string, unknown> = {}
  const a: Record<string, unknown> = {}
  for (const k of keys) {
    if (!(k in after)) continue
    const x = plain(before[k])
    const y = plain(after[k])
    if (JSON.stringify(x) !== JSON.stringify(y)) {
      b[k] = x
      a[k] = y
    }
  }
  return Object.keys(a).length ? { before: b, after: a } : null
}

async function assertUnique(input: { code?: string; emailWork?: string; attendanceCode?: string | null }, exceptId?: string) {
  const not = exceptId ? { id: { not: exceptId } } : {}
  const fe: Record<string, string> = {}
  if (input.code && (await db.employee.count({ where: { code: input.code, ...not } }))) fe.code = 'Mã nhân viên đã tồn tại.'
  if (input.emailWork && (await db.employee.count({ where: { emailWork: input.emailWork, ...not } }))) fe.emailWork = 'Email công ty đã được dùng cho nhân viên khác.'
  if (input.attendanceCode && (await db.employee.count({ where: { attendanceCode: input.attendanceCode, ...not } }))) fe.attendanceCode = 'Mã chấm công đã được dùng.'
  const first = Object.values(fe)[0]
  if (first) throw new BusinessError(first, fe)
}

function toData(input: EmployeeInput) {
  return {
    code: input.code,
    attendanceCode: input.attendanceCode ?? null,
    fullName: input.fullName,
    dob: dbDate(input.dob),
    gender: input.gender,
    orgUnitId: input.orgUnitId,
    position: input.position,
    phone: input.phone,
    phoneSecondary: input.phoneSecondary ?? null,
    emailWork: input.emailWork,
    emailPersonal: input.emailPersonal ?? null,
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
    hireDate: dbDate(input.hireDate),
    socialInsuranceNo: input.socialInsuranceNo ?? null,
    healthFacility: input.healthFacility ?? null,
    avatarFileId: input.avatarFileId ?? null,
  }
}

async function assertUnit(orgUnitId: string) {
  const u = await db.orgUnit.findUnique({ where: { id: orgUnitId }, select: { isActive: true } })
  if (!u || !u.isActive) throw new BusinessError('Đơn vị không hợp lệ.', { orgUnitId: 'Chọn đơn vị đang hoạt động.' })
}

export async function createEmployee(actor: Actor, input: EmployeeInput, opts: { createAccount?: boolean } = {}) {
  assertRole(actor, 'HR')
  await assertUnique(input)
  await assertUnit(input.orgUnitId)
  const emp = await db.employee.create({ data: toData(input), select: { id: true } })
  await audit(actor, 'employee.create', { type: 'employee', id: emp.id }, { after: { code: input.code, fullName: input.fullName } })
  if (opts.createAccount) await createUser(actor, { employeeId: emp.id, email: input.emailWork, name: input.fullName, roles: [] })
  return emp.id
}

export async function updateEmployee(actor: Actor, id: string, input: EmployeeInput) {
  const { access } = await loadEmployeeAccess(actor, id)
  if (!access.canEdit) throw new ForbiddenError(access.self ? 'Hồ sơ của chính mình cần sửa ở “Hồ sơ của tôi”.' : undefined)
  await assertUnique(input, id)
  const before = await db.employee.findUniqueOrThrow({ where: { id } })
  if (before.orgUnitId !== input.orgUnitId) await assertUnit(input.orgUnitId)
  const data = toData(input)
  const d = diff(before, data, EMP_KEYS)
  if (!d) return
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id }, data })
    // Đổi email công ty → đổi email đăng nhập (nếu chưa ai dùng)
    if (d.after.emailWork) {
      const u = await tx.user.findUnique({ where: { employeeId: id }, select: { id: true } })
      if (u && !(await tx.user.count({ where: { email: data.emailWork, id: { not: u.id } } }))) await tx.user.update({ where: { id: u.id }, data: { email: data.emailWork } })
    }
    await audit(actor, 'employee.update', { type: 'employee', id }, { ...d, tx })
  })
}

/** FR-1.1: nhân viên tự sửa liên lạc + nơi ở hiện tại (hiệu lực ngay). */
export async function updateContact(actor: Actor, employeeId: string, input: ContactInput) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.self && !access.canEdit) throw new ForbiddenError()
  const before = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, include: { identity: true } })
  const empData = {
    phone: input.phone,
    phoneSecondary: input.phoneSecondary ?? null,
    emailPersonal: input.emailPersonal ?? null,
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
  }
  const addr = { currentAddressLine: input.currentAddressLine ?? null, currentWard: input.currentWard ?? null, currentProvince: input.currentProvince ?? null }
  const hasAddr = Object.values(addr).some(Boolean)
  if (hasAddr && !before.identity) throw new BusinessError('Cần khai báo CCCD và địa chỉ thường trú trước khi nhập nơi ở hiện tại.', { currentAddressLine: 'Khai báo CCCD trước.' })
  const d1 = diff(before, empData, Object.keys(empData))
  const d2 = before.identity ? diff(before.identity, addr, Object.keys(addr)) : null
  if (!d1 && !d2) return
  await db.$transaction(async (tx) => {
    if (d1) await tx.employee.update({ where: { id: employeeId }, data: empData })
    if (d2) await tx.employeeIdentity.update({ where: { employeeId }, data: addr })
    await audit(actor, 'employee.contact', { type: 'employee', id: employeeId }, { before: { ...d1?.before, ...d2?.before }, after: { ...d1?.after, ...d2?.after }, tx })
  })
}

/** “Cho nghỉ việc”: trạng thái LEFT, khóa tài khoản, gỡ vai trò quản lý đơn vị. */
export async function markEmployeeLeft(actor: Actor, input: { employeeId: string; leftOn: string; note?: string | null }) {
  const { emp, access } = await loadEmployeeAccess(actor, input.employeeId)
  if (!access.canEdit) throw new ForbiddenError()
  if (emp.status === 'LEFT') throw new BusinessError('Nhân viên đã ở trạng thái nghỉ việc.')
  const full = await db.employee.findUniqueOrThrow({ where: { id: emp.id }, select: { hireDate: true } })
  if (input.leftOn < dateKeyOfDbDate(full.hireDate)) throw new BusinessError('Ngày nghỉ phải sau ngày vào làm.', { leftOn: 'Ngày nghỉ phải sau ngày vào làm.' })
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: emp.id }, data: { status: 'LEFT', leftOn: dbDate(input.leftOn) } })
    const units = await tx.orgUnit.findMany({ where: { managerEmployeeId: emp.id }, select: { id: true, name: true } })
    if (units.length) await tx.orgUnit.updateMany({ where: { managerEmployeeId: emp.id }, data: { managerEmployeeId: null } })
    const user = await tx.user.findUnique({ where: { employeeId: emp.id }, select: { id: true } })
    if (user) {
      await tx.user.update({ where: { id: user.id }, data: { isActive: false } })
      await tx.session.deleteMany({ where: { userId: user.id } })
    }
    await audit(actor, 'employee.left', { type: 'employee', id: emp.id }, { before: { status: 'ACTIVE' }, after: { status: 'LEFT', leftOn: input.leftOn, note: input.note ?? null, unmanagedUnits: units.map((u) => u.name) }, tx })
  })
}

// ───────────── Tìm kiếm (Backend Schema 7) ─────────────

export async function searchEmployees(actor: Actor, q: string) {
  if (!hasRole(actor, 'HR', 'LEADER', 'MANAGER')) throw new ForbiddenError()
  const term = unaccent(q)
  if (term.length < 2) return []
  const all = hasRole(actor, 'HR', 'LEADER')
  const paths = actor.managedUnitPaths.map((p) => p + '%')
  if (!all && !paths.length) return []
  const self = actor.employeeId ?? '00000000-0000-0000-0000-000000000000'
  const like = '%' + term.replace(/[\\%_]/g, (c) => '\\' + c) + '%'
  const rows = await db.$queryRaw<{ id: string; code: string; full_name: string; avatar_file_id: string | null; unit: string }[]>`
    SELECT e.id, e.code, e.full_name, e.avatar_file_id, u.name AS unit
      FROM employees e JOIN org_units u ON u.id = e.org_unit_id
     WHERE e.status = 'ACTIVE'
       AND e.search_text LIKE ${like}
       AND (${all}::boolean OR (u.path LIKE ANY (${paths}::text[]) AND e.id <> ${self}::uuid))
     ORDER BY similarity(e.search_text, ${term}) DESC, e.full_name
     LIMIT 8`
  return rows.map((r) => ({ id: r.id, code: r.code, fullName: r.full_name, avatarFileId: r.avatar_file_id, unit: r.unit }))
}

// ───────────── Lịch sử (FR-1.7) ─────────────

export async function employeeHistory(actor: Actor, id: string, page = 1) {
  const { access } = await loadEmployeeAccess(actor, id)
  if (!access.sensitive) throw new ForbiddenError()
  const types = access.party ? ['employee', 'employee_party'] : ['employee']
  const where = { entityType: { in: types }, entityId: id }
  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { at: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, at: true, action: true, before: true, after: true, actorUserId: true },
    }),
  ])
  const actorIds = [...new Set(rows.map((r) => r.actorUserId).filter((x): x is string => !!x))]
  const names = new Map((await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]))
  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    rows: rows.map((r) => ({
      id: String(r.id),
      at: r.at,
      action: r.action,
      actorName: r.actorUserId ? (names.get(r.actorUserId) ?? '—') : 'Hệ thống',
      before: (r.before ?? null) as Record<string, unknown> | null,
      after: (r.after ?? null) as Record<string, unknown> | null,
    })),
  }
}

// ───────────── /welcome (App Flow 3.1) ─────────────

export async function markProfileReviewed(actor: Actor) {
  if (!actor.employeeId) return
  await db.employee.update({ where: { id: actor.employeeId }, data: { profileReviewedAt: new Date() } })
  await audit(actor, 'employee.profile_reviewed', { type: 'employee', id: actor.employeeId })
}

export async function skipWelcome(actor: Actor) {
  if (!actor.employeeId) return
  await db.employee.update({ where: { id: actor.employeeId }, data: { welcomeSkips: { increment: 1 } } })
}

export async function orgUnitOptions(tx: Tx = db) {
  const units = await tx.orgUnit.findMany({ where: { isActive: true }, orderBy: [{ path: 'asc' }], select: { id: true, name: true, code: true, path: true, sortOrder: true } })
  return sortTree(units).map((u) => ({ id: u.id, name: u.name, code: u.code, depth: u.path.split('/').filter(Boolean).length - 1 }))
}

/** Sắp xếp danh sách phẳng theo thứ tự cây (cha trước con, anh em theo sort_order rồi tên). */
export function sortTree<T extends { id: string; path: string; sortOrder: number; name: string }>(units: T[]): T[] {
  const byParent = new Map<string, T[]>()
  for (const u of units) {
    const parts = u.path.split('/').filter(Boolean)
    const parent = parts.length > 1 ? parts[parts.length - 2]! : ''
    const list = byParent.get(parent) ?? []
    list.push(u)
    byParent.set(parent, list)
  }
  const ids = new Set(units.map((u) => u.id))
  const out: T[] = []
  const walk = (parent: string) => {
    const list = (byParent.get(parent) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'))
    for (const u of list) {
      out.push(u)
      walk(u.id)
    }
  }
  walk('')
  // Gốc có cha bị ẩn (không active): thêm phần còn lại theo path
  for (const [parent] of byParent) if (parent && !ids.has(parent)) walk(parent)
  return out
}

/** Thông tin ngắn để điền sẵn ô chọn nhân viên. */
export async function employeeBrief(id: string) {
  const e = await db.employee.findUnique({ where: { id }, select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } })
  return e ? { id: e.id, code: e.code, fullName: e.fullName, unit: e.orgUnit.name } : null
}
