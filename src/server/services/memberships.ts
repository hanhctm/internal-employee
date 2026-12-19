import { db, type Tx } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, hasPermission, hasRole, type Actor } from '@/server/actor'
import { decrypt, encrypt } from '@/server/crypto'
import { canSeeParty, loadEmployeeAccess, sortTree } from '@/server/services/employees'
import { addMonthsKey, ageAt, dateKeyOfDbDate, dbDate, todayKey } from '@/lib/time'
import type { MembershipInput } from '@/lib/schemas/employees'

type Org = { id: string; code: string; name: string; isParty: boolean; genderRestriction: 'MALE' | 'FEMALE' | null; maxAgeYears: number | null }

/** Ghi đoàn thể: HR; tổ chức Đảng cần thêm PARTY_VIEW (Backend Schema 5). */
function assertCanWrite(actor: Actor, org: { isParty: boolean }) {
  if (!hasRole(actor, 'HR')) throw new ForbiddenError()
  if (org.isParty && !hasPermission(actor, 'PARTY_VIEW')) throw new ForbiddenError('Cần quyền xem thông tin Đảng viên (PARTY_VIEW).')
}

/** Đọc danh sách thành viên 1 tổ chức: HR, LEADER, cán bộ phụ trách tổ chức đó; Đảng cần PARTY_VIEW. */
export function canReadOrg(actor: Actor, org: { id: string; isParty: boolean }) {
  const base = hasRole(actor, 'HR', 'LEADER') || actor.unionOfficerOf.includes(org.id)
  return base && (!org.isParty || hasPermission(actor, 'PARTY_VIEW'))
}

export const auditType = (org: { isParty: boolean }) => (org.isParty ? 'employee_party' : 'employee')

async function loadOrg(id: string, tx: Tx = db): Promise<Org> {
  const org = await tx.unionOrganization.findUnique({ where: { id }, select: { id: true, code: true, name: true, isParty: true, genderRestriction: true, maxAgeYears: true, isActive: true } })
  if (!org || !org.isActive) throw new NotFoundError('Không tìm thấy tổ chức.')
  return org
}

/** Kiểm tra giới tính (HOIPN chỉ nhân viên nữ) và trùng tư cách đang sinh hoạt. */
async function assertEligible(tx: Tx, org: Org, emp: { id: string; gender: string; fullName: string }) {
  if (org.genderRestriction && emp.gender !== org.genderRestriction)
    throw new BusinessError(`${org.name} chỉ gồm nhân viên ${org.genderRestriction === 'FEMALE' ? 'nữ' : 'nam'} (${emp.fullName}).`)
  const active = await tx.membership.count({ where: { employeeId: emp.id, organizationId: org.id, status: 'ACTIVE' } })
  if (active) throw new BusinessError(`${emp.fullName} đang sinh hoạt trong ${org.name}.`)
}

/** Tab Đoàn thể: thẻ theo tổ chức (Đảng chỉ khi được xem). */
export async function employeeMemberships(actor: Actor, employeeId: string) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.memberships) throw new ForbiddenError()
  const rows = await db.membership.findMany({
    where: { employeeId, ...(access.party ? {} : { organization: { isParty: false } }) },
    orderBy: [{ status: 'asc' }, { joinedOn: 'desc' }],
    include: { organization: { select: { id: true, code: true, name: true, isParty: true, sortOrder: true } }, partyDetails: true },
  })
  // App Flow 9.3: xem thông tin Đảng viên được ghi nhật ký
  const partyRows = rows.filter((m) => m.organization.isParty)
  if (partyRows.length) await audit(actor, 'party.view', { type: 'employee_party', id: employeeId }, { after: { organization: partyRows[0]!.organization.name } })
  return rows
    .sort((a, b) => Number(a.status !== 'ACTIVE') - Number(b.status !== 'ACTIVE') || a.organization.sortOrder - b.organization.sortOrder)
    .map((m) => ({
      id: m.id,
      organization: m.organization,
      joinedOn: m.joinedOn,
      cellName: m.cellName,
      positionTitle: m.positionTitle,
      status: m.status,
      endedOn: m.endedOn,
      note: m.note,
      party: m.partyDetails
        ? { admittedOn: m.partyDetails.admittedOn, officialOn: m.partyDetails.officialOn, cardMasked: m.partyDetails.cardNoEnc ? `****${decrypt(m.partyDetails.cardNoEnc).slice(-4)}` : null }
        : null,
    }))
}

/** Tổ chức mà người xem được thêm thành viên vào. */
export async function writableOrganizations(actor: Actor) {
  if (!hasRole(actor, 'HR')) return []
  const orgs = await db.unionOrganization.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, code: true, name: true, isParty: true, genderRestriction: true } })
  return orgs.filter((o) => !o.isParty || hasPermission(actor, 'PARTY_VIEW'))
}

export async function addMembership(actor: Actor, input: MembershipInput) {
  const org = await loadOrg(input.organizationId)
  assertCanWrite(actor, org)
  const emp = await db.employee.findUnique({ where: { id: input.employeeId }, select: { id: true, gender: true, fullName: true, status: true } })
  if (!emp || emp.status !== 'ACTIVE') throw new NotFoundError('Không tìm thấy nhân viên đang làm việc.')
  if (org.isParty && !input.party) throw new BusinessError('Nhập ngày vào Đảng.', { 'party.admittedOn': 'Nhập ngày vào Đảng.' })
  return db.$transaction(async (tx) => {
    await assertEligible(tx, org, emp)
    const m = await tx.membership.create({
      data: { employeeId: emp.id, organizationId: org.id, joinedOn: dbDate(input.joinedOn), cellName: input.cellName ?? null, positionTitle: input.positionTitle ?? null, note: input.note ?? null },
      select: { id: true },
    })
    if (org.isParty && input.party) await upsertParty(tx, m.id, input.party)
    await audit(actor, 'membership.add', { type: auditType(org), id: emp.id }, { after: { organization: org.name, joinedOn: input.joinedOn, cellName: input.cellName ?? null, positionTitle: input.positionTitle ?? null }, tx })
    return m.id
  })
}

export async function upsertParty(tx: Tx, membershipId: string, p: NonNullable<MembershipInput['party']>) {
  const data = { admittedOn: dbDate(p.admittedOn), officialOn: p.officialOn ? dbDate(p.officialOn) : null, ...(p.cardNo ? { cardNoEnc: encrypt(p.cardNo) } : {}) }
  await tx.partyMemberDetail.upsert({ where: { membershipId }, create: { membershipId, ...data }, update: data })
}

export async function updateMembership(actor: Actor, input: { id: string; joinedOn: string; cellName?: string | null; positionTitle?: string | null; note?: string | null; party?: MembershipInput['party'] }) {
  const m = await db.membership.findUnique({ where: { id: input.id }, include: { organization: true } })
  if (!m) throw new NotFoundError()
  assertCanWrite(actor, m.organization)
  await db.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: m.id }, data: { joinedOn: dbDate(input.joinedOn), cellName: input.cellName ?? null, positionTitle: input.positionTitle ?? null, note: input.note ?? null } })
    if (m.organization.isParty && input.party) await upsertParty(tx, m.id, input.party)
    await audit(actor, 'membership.update', { type: auditType(m.organization), id: m.employeeId }, {
      before: { organization: m.organization.name, joinedOn: dateKeyOfDbDate(m.joinedOn), cellName: m.cellName, positionTitle: m.positionTitle },
      after: { organization: m.organization.name, joinedOn: input.joinedOn, cellName: input.cellName ?? null, positionTitle: input.positionTitle ?? null, ...(input.party?.cardNo ? { cardNo: true } : {}) },
      tx,
    })
  })
}

export async function endMembership(actor: Actor, input: { id: string; status: 'TRANSFERRED' | 'GRADUATED' | 'ENDED'; endedOn: string; note?: string | null }) {
  const m = await db.membership.findUnique({ where: { id: input.id }, include: { organization: true } })
  if (!m) throw new NotFoundError()
  assertCanWrite(actor, m.organization)
  if (m.status !== 'ACTIVE') throw new BusinessError('Tư cách thành viên này đã kết thúc.')
  if (input.endedOn < dateKeyOfDbDate(m.joinedOn)) throw new BusinessError('Ngày kết thúc phải sau ngày gia nhập.', { endedOn: 'Ngày kết thúc phải sau ngày gia nhập.' })
  await db.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: m.id }, data: { status: input.status, endedOn: dbDate(input.endedOn), note: input.note ?? m.note } })
    await audit(actor, 'membership.end', { type: auditType(m.organization), id: m.employeeId }, { before: { organization: m.organization.name, status: 'ACTIVE' }, after: { organization: m.organization.name, status: input.status, endedOn: input.endedOn, note: input.note ?? null }, tx })
  })
}

/** Thêm hàng loạt; báo từng người không hợp lệ thay vì hủy cả lô. */
export async function bulkAddMembers(actor: Actor, input: { organizationId: string; employeeIds: string[]; joinedOn: string; cellName?: string | null }) {
  const org = await loadOrg(input.organizationId)
  assertCanWrite(actor, org)
  if (org.isParty) throw new BusinessError('Đảng viên cần nhập ngày vào Đảng từng người — vui lòng thêm trong hồ sơ.')
  const emps = await db.employee.findMany({ where: { id: { in: input.employeeIds }, status: 'ACTIVE' }, select: { id: true, gender: true, fullName: true } })
  const added: string[] = []
  const skipped: { name: string; reason: string }[] = []
  for (const emp of emps) {
    try {
      await db.$transaction(async (tx) => {
        await assertEligible(tx, org, emp)
        await tx.membership.create({ data: { employeeId: emp.id, organizationId: org.id, joinedOn: dbDate(input.joinedOn), cellName: input.cellName ?? null } })
        await audit(actor, 'membership.add', { type: 'employee', id: emp.id }, { after: { organization: org.name, joinedOn: input.joinedOn, cellName: input.cellName ?? null }, tx })
      })
      added.push(emp.fullName)
    } catch (e) {
      if (e instanceof BusinessError) skipped.push({ name: emp.fullName, reason: e.message })
      else throw e
    }
  }
  return { added: added.length, skipped }
}

// ───────────── /unions ─────────────

/** Tổng quan: số thành viên đang sinh hoạt theo tổ chức × đơn vị (FR-2.5). */
export async function unionOverview(actor: Actor) {
  const orgs = (await db.unionOrganization.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } })).filter((o) => canReadOrg(actor, o))
  if (!orgs.length) throw new ForbiddenError()
  const counts = await db.membership.groupBy({
    by: ['organizationId'],
    where: { status: 'ACTIVE', organizationId: { in: orgs.map((o) => o.id) }, employee: { status: 'ACTIVE' } },
    _count: true,
  })
  const byUnitRaw = await db.$queryRaw<{ org_id: string; unit_id: string; n: bigint }[]>`
    SELECT m.organization_id AS org_id, e.org_unit_id AS unit_id, count(*) AS n
      FROM memberships m JOIN employees e ON e.id = m.employee_id
     WHERE m.status = 'ACTIVE' AND e.status = 'ACTIVE' AND m.organization_id = ANY (${orgs.map((o) => o.id)}::uuid[])
     GROUP BY 1, 2`
  const units = sortTree(await db.orgUnit.findMany({ where: { isActive: true }, select: { id: true, name: true, path: true, sortOrder: true } }))
  const headcount = await db.employee.groupBy({ by: ['orgUnitId'], where: { status: 'ACTIVE' }, _count: true })
  const matrix = units.map((u) => ({
    unit: { id: u.id, name: u.name, depth: u.path.split('/').filter(Boolean).length - 1 },
    headcount: headcount.find((h) => h.orgUnitId === u.id)?._count ?? 0,
    counts: Object.fromEntries(orgs.map((o) => [o.code, Number(byUnitRaw.find((r) => r.org_id === o.id && r.unit_id === u.id)?.n ?? 0)])),
  }))
  return {
    orgs: orgs.map((o) => ({ id: o.id, code: o.code, name: o.name, isParty: o.isParty, total: counts.find((c) => c.organizationId === o.id)?._count ?? 0 })),
    matrix,
    reminders: await unionReminders(actor),
  }
}

/** FR-2.4: Đoàn viên đủ tuổi trưởng thành; Đảng viên dự bị > 12 tháng chưa chính thức. */
export async function unionReminders(actor: Actor, today = todayKey()) {
  if (!hasRole(actor, 'HR')) return { youthOverAge: [], probationOverdue: [] }
  const doan = await db.membership.findMany({
    where: { status: 'ACTIVE', organization: { maxAgeYears: { not: null } }, employee: { status: 'ACTIVE' } },
    select: { employee: { select: { id: true, fullName: true, code: true, dob: true } }, organization: { select: { name: true, maxAgeYears: true } } },
  })
  const youthOverAge = doan
    .map((m) => ({ ...m.employee, org: m.organization.name, maxAge: m.organization.maxAgeYears ?? 30, age: ageAt(dateKeyOfDbDate(m.employee.dob), today) }))
    .filter((m) => m.age >= m.maxAge)
  let probationOverdue: { id: string; fullName: string; code: string; admittedOn: Date }[] = []
  if (canSeeParty(actor)) {
    const cutoff = dbDate(addMonthsKey(today, -12))
    const rows = await db.partyMemberDetail.findMany({
      where: { officialOn: null, admittedOn: { lt: cutoff }, membership: { status: 'ACTIVE', employee: { status: 'ACTIVE' } } },
      select: { admittedOn: true, membership: { select: { employee: { select: { id: true, fullName: true, code: true } } } } },
    })
    probationOverdue = rows.map((r) => ({ ...r.membership.employee, admittedOn: r.admittedOn }))
  }
  return { youthOverAge, probationOverdue }
}

export async function orgByCode(actor: Actor, code: string) {
  const org = await db.unionOrganization.findUnique({ where: { code: code.toUpperCase() } })
  if (!org || !org.isActive) throw new NotFoundError('Không tìm thấy tổ chức.')
  if (!canReadOrg(actor, org)) throw new ForbiddenError()
  return org
}

export async function orgMembers(actor: Actor, code: string, f: { status?: string; unit?: string; q?: string; page?: number }) {
  const org = await orgByCode(actor, code)
  const status = (['ACTIVE', 'TRANSFERRED', 'GRADUATED', 'ENDED'].includes(f.status ?? '') ? f.status : 'ACTIVE') as 'ACTIVE'
  const unit = f.unit ? await db.orgUnit.findUnique({ where: { id: f.unit }, select: { path: true } }) : null
  const where = {
    organizationId: org.id,
    status,
    employee: {
      ...(unit ? { orgUnit: { path: { startsWith: unit.path } } } : {}),
      ...(f.q ? { searchText: { contains: (await import('@/lib/text')).unaccent(f.q) } } : {}),
    },
  }
  const page = Math.max(1, f.page ?? 1)
  const [total, rows] = await Promise.all([
    db.membership.count({ where }),
    db.membership.findMany({
      where,
      orderBy: [{ employee: { orgUnit: { sortOrder: 'asc' } } }, { employee: { code: 'asc' } }],
      skip: (page - 1) * 20,
      take: 20,
      include: {
        employee: { select: { id: true, code: true, fullName: true, gender: true, dob: true, status: true, orgUnit: { select: { name: true } } } },
        partyDetails: { select: { admittedOn: true, officialOn: true } },
      },
    }),
  ])
  if (org.isParty) await audit(actor, 'party.view', { type: 'union_organization', id: org.id }, { after: { organization: org.name, page, status, count: rows.length } })
  return { org, status, total, page, pageSize: 20, rows }
}

/** Nhân viên đang làm việc chưa thuộc tổ chức (cho “Thêm hàng loạt”). */
export async function candidatesFor(actor: Actor, orgId: string) {
  const org = await loadOrg(orgId)
  assertCanWrite(actor, org)
  return db.employee.findMany({
    where: { status: 'ACTIVE', ...(org.genderRestriction ? { gender: org.genderRestriction } : {}), memberships: { none: { organizationId: org.id, status: 'ACTIVE' } } },
    orderBy: [{ orgUnit: { sortOrder: 'asc' } }, { code: 'asc' }],
    select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } },
  })
}

/** Xuất Excel thành viên 1 tổ chức. */
export async function exportOrgMembers(actor: Actor, code: string) {
  const org = await orgByCode(actor, code)
  const rows = await db.membership.findMany({
    where: { organizationId: org.id, status: 'ACTIVE', employee: { status: 'ACTIVE' } },
    orderBy: [{ employee: { orgUnit: { sortOrder: 'asc' } } }, { employee: { code: 'asc' } }],
    include: { employee: { select: { code: true, fullName: true, gender: true, dob: true, position: true, orgUnit: { select: { name: true } } } }, partyDetails: true },
  })
  await audit(actor, 'export.unions', { type: 'report' }, { after: { organization: org.code, count: rows.length } })
  return { org, rows }
}
