import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasRole, type Actor } from '@/server/actor'
import { encrypt, last4 } from '@/server/crypto'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { notify, notifyEmployees, usersOfEmployees, usersWithRole } from '@/server/notify'
import { memberWarnings, reportDueOn, statusByDate, type MemberWarning, type TripStatus } from '@/server/rules/trips'
import type { PassportInput, TripInput } from '@/lib/schemas/trip'
import { canSeeParty, loadEmployeeAccess } from './employees'
import { assertOwnUpload, fileMeta } from './files'
import { recomputeDays } from './attendance'
import { getRules } from './rules'
import { dateKeyOfDbDate, dbDate, fmtDateKey, todayKey, type DateKey } from '@/lib/time'

/**
 * M3 — Công tác nước ngoài (PRD 5.4, Backend Schema 2.5, App Flow 4 “Công tác của tôi”, 6 “Công tác nước ngoài”).
 * Ngày công tác thành day_type = TRIP do attendance-engine tự nhận diện; ở đây chỉ gọi tính lại những ngày bị ảnh hưởng.
 */

const k = dateKeyOfDbDate
const OPEN_STATUSES = ['PLANNED', 'ONGOING', 'RETURNED'] as const

// ───────────── Hộ chiếu ─────────────

export async function listPassports(actor: Actor, employeeId: string) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.sensitive) throw new ForbiddenError()
  const rows = await db.passport.findMany({ where: { employeeId }, orderBy: [{ isCurrent: 'desc' }, { expiresOn: 'desc' }] })
  return rows.map((p) => ({ id: p.id, masked: `••••${p.numberLast4}`, type: p.type, issuedOn: k(p.issuedOn), expiresOn: k(p.expiresOn), heldByOrg: p.heldByOrg, isCurrent: p.isCurrent }))
}

/** HR nhập/sửa hộ chiếu. Hộ chiếu mới cùng loại thay hộ chiếu hiện hành (cũ giữ lại làm lịch sử). */
export async function upsertPassport(actor: Actor, input: PassportInput) {
  assertRole(actor, 'HR')
  const data = { type: input.type, issuedOn: dbDate(input.issuedOn), expiresOn: dbDate(input.expiresOn), heldByOrg: input.heldByOrg }
  const num = input.number ? { numberEnc: encrypt(input.number), numberLast4: last4(input.number) } : {}
  return db.$transaction(async (tx) => {
    if (input.id) {
      const old = await tx.passport.findUnique({ where: { id: input.id } })
      if (!old || old.employeeId !== input.employeeId) throw new NotFoundError()
      await tx.passport.update({ where: { id: old.id }, data: { ...data, ...num } })
      await audit(actor, 'passport.update', { type: 'employee', id: input.employeeId }, { before: { type: old.type, expiresOn: k(old.expiresOn) }, after: { type: input.type, expiresOn: input.expiresOn, number: input.number ? 'đã thay đổi' : undefined }, tx })
      return { id: old.id }
    }
    await tx.passport.updateMany({ where: { employeeId: input.employeeId, type: input.type, isCurrent: true }, data: { isCurrent: false } })
    const p = await tx.passport.create({ data: { ...data, ...(num as { numberEnc: Uint8Array<ArrayBuffer>; numberLast4: string }), employeeId: input.employeeId } })
    await audit(actor, 'passport.create', { type: 'employee', id: input.employeeId }, { after: { type: input.type, expiresOn: input.expiresOn, number: 'đã nhập' }, tx })
    return { id: p.id }
  })
}

// ───────────── Cảnh báo người đi ─────────────

/** Hộ chiếu dùng cho chuyến: hộ chiếu hiện hành còn hạn lâu nhất (ưu tiên công vụ khi bằng nhau). */
async function currentPassports(employeeIds: string[]) {
  const rows = await db.passport.findMany({ where: { employeeId: { in: employeeIds }, isCurrent: true }, orderBy: [{ expiresOn: 'desc' }] })
  const m = new Map<string, (typeof rows)[number]>()
  for (const p of rows) if (!m.has(p.employeeId)) m.set(p.employeeId, p)
  return m
}

async function partyMembers(employeeIds: string[]) {
  const rows = await db.membership.findMany({ where: { employeeId: { in: employeeIds }, status: 'ACTIVE', organization: { isParty: true } }, select: { employeeId: true } })
  return new Set(rows.map((r) => r.employeeId))
}

/** Cảnh báo khi thêm người đi (FR-3.4, 3.8): chưa có/sắp hết hạn hộ chiếu, trùng chuyến khác, Đảng viên (chỉ với PARTY_VIEW). */
export async function memberChecks(actor: Actor, input: { tripId?: string; employeeIds: string[]; departOn: DateKey; returnOn: DateKey }) {
  if (!hasRole(actor, 'HR', 'LEADER')) throw new ForbiddenError()
  const ids = [...new Set(input.employeeIds)]
  const [rules, passports, party, others] = await Promise.all([
    getRules(),
    currentPassports(ids),
    canSeeParty(actor) ? partyMembers(ids) : Promise.resolve(new Set<string>()),
    db.tripMember.findMany({
      where: { employeeId: { in: ids }, trip: { status: { not: 'CANCELLED' }, ...(input.tripId ? { id: { not: input.tripId } } : {}), departOn: { lte: dbDate(input.returnOn) } } },
      select: { employeeId: true, trip: { select: { decisionNo: true, departOn: true, returnOn: true, actualReturnOn: true } } },
    }),
  ])
  const out: Record<string, MemberWarning[]> = {}
  for (const id of ids) {
    const p = passports.get(id)
    out[id] = memberWarnings({
      passportExpiresOn: p ? k(p.expiresOn) : null,
      departOn: input.departOn,
      returnOn: input.returnOn,
      minValidityMonths: rules.trips.passportMinValidityMonths,
      otherTrips: others.filter((o) => o.employeeId === id).map((o) => ({ decisionNo: o.trip.decisionNo, departOn: k(o.trip.departOn), returnOn: k(o.trip.actualReturnOn ?? o.trip.returnOn) })),
      isPartyMember: party.has(id),
    })
  }
  return out
}

// ───────────── Đọc ─────────────

export type TripTab = 'ongoing' | 'upcoming' | 'unreported' | 'all'
const TAB_WHERE: Record<TripTab, object> = {
  ongoing: { status: 'ONGOING' },
  upcoming: { status: 'PLANNED' },
  unreported: { status: 'RETURNED' },
  all: {},
}

/** Trạng thái hiển thị: Đã về mà quá hạn nộp báo cáo → OVERDUE. */
function displayStatus(t: { status: TripStatus; returnOn: Date; actualReturnOn: Date | null }, reportDueDays: number, today = todayKey()): string {
  if (t.status !== 'RETURNED') return t.status
  return reportDueOn({ returnOn: k(t.returnOn), actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null }, reportDueDays) < today ? 'OVERDUE' : 'RETURNED'
}

const tripListSelect = {
  id: true,
  decisionNo: true,
  purpose: true,
  departOn: true,
  returnOn: true,
  actualReturnOn: true,
  status: true,
  countries: { select: { country: { select: { code: true, nameVi: true } } } },
  members: { select: { isLeader: true, reportSubmittedAt: true, employee: { select: { id: true, fullName: true } } } },
} as const

export async function listTrips(actor: Actor, f: { tab: TripTab; q?: string; year?: number; page: number }) {
  if (!hasRole(actor, 'HR', 'LEADER')) throw new ForbiddenError()
  const and: object[] = [TAB_WHERE[f.tab]]
  if (f.q) and.push({ OR: [{ decisionNo: { contains: f.q, mode: 'insensitive' } }, { purpose: { contains: f.q, mode: 'insensitive' } }, { members: { some: { employee: { fullName: { contains: f.q, mode: 'insensitive' } } } } }] })
  if (f.year) and.push({ departOn: { gte: dbDate(`${f.year}-01-01`), lte: dbDate(`${f.year}-12-31`) } })
  const where = { AND: and }
  const pageSize = 30
  const [total, rows, counts, rules] = await Promise.all([
    db.overseasTrip.count({ where }),
    db.overseasTrip.findMany({ where, orderBy: [{ departOn: f.tab === 'upcoming' ? 'asc' : 'desc' }], skip: (f.page - 1) * pageSize, take: pageSize, select: tripListSelect }),
    db.overseasTrip.groupBy({ by: ['status'], _count: true }),
    getRules(),
  ])
  const c = new Map(counts.map((x) => [x.status, x._count]))
  return {
    total,
    page: f.page,
    pageSize,
    counts: { ongoing: c.get('ONGOING') ?? 0, upcoming: c.get('PLANNED') ?? 0, unreported: c.get('RETURNED') ?? 0 },
    rows: rows.map((t) => ({
      id: t.id,
      decisionNo: t.decisionNo,
      purpose: t.purpose,
      countries: t.countries.map((x) => x.country.nameVi),
      departOn: k(t.departOn),
      returnOn: k(t.actualReturnOn ?? t.returnOn),
      memberCount: t.members.length,
      leader: t.members.find((m) => m.isLeader)?.employee.fullName ?? null,
      reported: t.members.filter((m) => m.reportSubmittedAt).length,
      status: displayStatus(t, rules.trips.reportDueDays),
    })),
  }
}

/** Chi tiết chuyến: HR/LEADER, hoặc người trong đoàn. */
export async function getTrip(actor: Actor, id: string) {
  const t = await db.overseasTrip.findUnique({
    where: { id },
    include: {
      countries: { select: { country: { select: { code: true, nameVi: true } } } },
      members: {
        orderBy: [{ isLeader: 'desc' }, { employee: { fullName: 'asc' } }],
        select: {
          employeeId: true,
          isLeader: true,
          reportSummary: true,
          reportSubmittedAt: true,
          reportFileId: true,
          employee: { select: { id: true, code: true, fullName: true, position: true, orgUnit: { select: { name: true } } } },
          passport: { select: { numberLast4: true, type: true, expiresOn: true } },
        },
      },
    },
  })
  if (!t) throw new NotFoundError('Không tìm thấy chuyến công tác.')
  const staff = hasRole(actor, 'HR', 'LEADER')
  const isMember = t.members.some((m) => m.employeeId === actor.employeeId)
  if (!staff && !isMember) throw new ForbiddenError()
  const rules = await getRules()
  const back = k(t.actualReturnOn ?? t.returnOn)
  const warnings = staff && t.status !== 'CANCELLED' ? await memberChecks(actor, { tripId: t.id, employeeIds: t.members.map((m) => m.employeeId), departOn: k(t.departOn), returnOn: back }) : {}
  const [decisionFile, creator] = await Promise.all([fileMeta(actor, t.decisionFileId), db.user.findUnique({ where: { id: t.createdBy }, select: { name: true } })])
  const reportFiles = await Promise.all(t.members.map((m) => (staff || m.employeeId === actor.employeeId ? fileMeta(actor, m.reportFileId) : null)))
  return {
    id: t.id,
    decisionNo: t.decisionNo,
    decisionDate: k(t.decisionDate),
    decisionFile,
    purpose: t.purpose,
    hostOrganization: t.hostOrganization,
    cities: t.cities,
    countries: t.countries.map((x) => x.country),
    departOn: k(t.departOn),
    returnOn: k(t.returnOn),
    actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null,
    fundingSource: t.fundingSource,
    estimatedCost: t.estimatedCost ? Number(t.estimatedCost) : null,
    status: t.status,
    displayStatus: displayStatus(t, rules.trips.reportDueDays),
    cancelledReason: t.cancelledReason,
    createdAt: t.createdAt,
    createdBy: creator?.name ?? null,
    reportDueOn: reportDueOn({ returnOn: k(t.returnOn), actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null }, rules.trips.reportDueDays),
    members: t.members.map((m, i) => ({
      employee: m.employee,
      isLeader: m.isLeader,
      passport: staff && m.passport ? { masked: `••••${m.passport.numberLast4}`, type: m.passport.type, expiresOn: k(m.passport.expiresOn) } : null,
      reportSubmittedAt: m.reportSubmittedAt,
      reportSummary: staff || m.employeeId === actor.employeeId ? m.reportSummary : null,
      reportFile: reportFiles[i] ?? null,
      warnings: warnings[m.employeeId] ?? [],
    })),
    canEdit: hasRole(actor, 'HR') && (OPEN_STATUSES as readonly string[]).includes(t.status),
    isHr: hasRole(actor, 'HR'),
    isStaff: staff,
  }
}

/** Dữ liệu cho form sửa chuyến. */
export async function tripFormData(actor: Actor, id?: string) {
  assertRole(actor, 'HR')
  const countries = await db.country.findMany({ where: { isActive: true }, orderBy: { nameVi: 'asc' }, select: { code: true, nameVi: true } })
  if (!id) return { countries, trip: null }
  const t = await db.overseasTrip.findUnique({
    where: { id },
    include: { countries: true, members: { select: { employeeId: true, isLeader: true, reportSubmittedAt: true, employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } } } } },
  })
  if (!t) throw new NotFoundError()
  return {
    countries,
    trip: {
      id: t.id,
      status: t.status,
      decisionNo: t.decisionNo,
      decisionDate: k(t.decisionDate),
      decisionFile: await fileMeta(actor, t.decisionFileId),
      purpose: t.purpose,
      hostOrganization: t.hostOrganization ?? '',
      cities: t.cities ?? '',
      countries: t.countries.map((c) => c.countryCode),
      departOn: k(t.departOn),
      returnOn: k(t.returnOn),
      fundingSource: t.fundingSource ?? '',
      estimatedCost: t.estimatedCost ? Number(t.estimatedCost) : null,
      members: t.members.map((m) => ({ id: m.employee.id, code: m.employee.code, fullName: m.employee.fullName, unit: m.employee.orgUnit.name, isLeader: m.isLeader, reported: !!m.reportSubmittedAt })),
    },
  }
}

// ───────────── Ghi (HR) ─────────────

/** Tính lại ngày công những ngày (đến hôm nay) bị ảnh hưởng của từng người — ngày công tác thành TRIP, lượt trễ rơi vào → hủy. */
async function recomputeMembers(pairs: { employeeId: string; from: DateKey; to: DateKey }[]) {
  let cancelled = 0
  for (const p of pairs) cancelled += (await recomputeDays(p.employeeId, p.from, p.to)).cancelled
  return cancelled
}

async function assertCountries(codes: string[]) {
  const n = await db.country.count({ where: { code: { in: codes }, isActive: true } })
  if (n !== new Set(codes).size) throw new BusinessError('Có quốc gia không hợp lệ.', { countries: 'Chọn lại quốc gia.' })
}

async function notifyAdded(tripId: string, decisionNo: string, employeeIds: string[]) {
  await notifyEmployees(employeeIds, { type: 'trip.added', title: `Bạn có tên trong chuyến công tác ${decisionNo}`, link: `/me/trips#${tripId}` })
}

export async function createTrip(actor: Actor, input: TripInput) {
  assertRole(actor, 'HR')
  await assertCountries(input.countries)
  if (input.decisionFileId) await assertOwnUpload(actor, input.decisionFileId, 'decision')
  const ids = input.members.map((m) => m.employeeId)
  const passports = await currentPassports(ids)
  const status = statusByDate({ status: 'PLANNED', departOn: input.departOn, returnOn: input.returnOn, actualReturnOn: null }, todayKey())
  const trip = await db.$transaction(async (tx) => {
    const t = await tx.overseasTrip.create({
      data: {
        decisionNo: input.decisionNo,
        decisionDate: dbDate(input.decisionDate),
        decisionFileId: input.decisionFileId ?? null,
        purpose: input.purpose,
        hostOrganization: input.hostOrganization ?? null,
        cities: input.cities ?? null,
        departOn: dbDate(input.departOn),
        returnOn: dbDate(input.returnOn),
        fundingSource: input.fundingSource ?? null,
        estimatedCost: input.estimatedCost ?? null,
        status,
        createdBy: actor.userId,
        countries: { create: input.countries.map((countryCode) => ({ countryCode })) },
        members: { create: input.members.map((m) => ({ employeeId: m.employeeId, isLeader: m.isLeader, passportId: passports.get(m.employeeId)?.id ?? null })) },
      },
    })
    await audit(actor, 'trip.create', { type: 'overseas_trip', id: t.id }, { after: { decisionNo: input.decisionNo, departOn: input.departOn, returnOn: input.returnOn, countries: input.countries, members: ids.length }, tx })
    return t
  })
  await notifyAdded(trip.id, trip.decisionNo, ids)
  const cancelled = await recomputeMembers(ids.map((employeeId) => ({ employeeId, from: input.departOn, to: input.returnOn })))
  const warnings = await memberChecks(actor, { tripId: trip.id, employeeIds: ids, departOn: input.departOn, returnOn: input.returnOn })
  return { id: trip.id, cancelledLates: cancelled, warningCount: Object.values(warnings).reduce((n, w) => n + w.length, 0) }
}

export async function updateTrip(actor: Actor, input: TripInput & { id: string }) {
  assertRole(actor, 'HR')
  const old = await db.overseasTrip.findUnique({ where: { id: input.id }, include: { members: true } })
  if (!old) throw new NotFoundError()
  if (!(OPEN_STATUSES as readonly string[]).includes(old.status)) throw new BusinessError('Chuyến đã hủy hoặc đã báo cáo — không sửa được.')
  await assertCountries(input.countries)
  if (input.decisionFileId && input.decisionFileId !== old.decisionFileId) await assertOwnUpload(actor, input.decisionFileId, 'decision')
  const newIds = new Set(input.members.map((m) => m.employeeId))
  const removed = old.members.filter((m) => !newIds.has(m.employeeId))
  if (removed.some((m) => m.reportSubmittedAt)) throw new BusinessError('Không bỏ được người đã nộp báo cáo khỏi đoàn.', { members: 'Người đã nộp báo cáo phải giữ trong đoàn.' })
  const oldIds = new Set(old.members.map((m) => m.employeeId))
  const added = input.members.filter((m) => !oldIds.has(m.employeeId)).map((m) => m.employeeId)
  const passports = await currentPassports(added)
  const actualReturnOn = old.actualReturnOn ? k(old.actualReturnOn) : null
  const status = statusByDate({ status: old.status, departOn: input.departOn, returnOn: input.returnOn, actualReturnOn }, todayKey())
  await db.$transaction(async (tx) => {
    await tx.overseasTrip.update({
      where: { id: old.id },
      data: {
        decisionNo: input.decisionNo,
        decisionDate: dbDate(input.decisionDate),
        decisionFileId: input.decisionFileId ?? null,
        purpose: input.purpose,
        hostOrganization: input.hostOrganization ?? null,
        cities: input.cities ?? null,
        departOn: dbDate(input.departOn),
        returnOn: dbDate(input.returnOn),
        fundingSource: input.fundingSource ?? null,
        estimatedCost: input.estimatedCost ?? null,
        status,
      },
    })
    await tx.tripCountry.deleteMany({ where: { tripId: old.id } })
    await tx.tripCountry.createMany({ data: input.countries.map((countryCode) => ({ tripId: old.id, countryCode })) })
    if (removed.length) await tx.tripMember.deleteMany({ where: { tripId: old.id, employeeId: { in: removed.map((m) => m.employeeId) } } })
    // Trưởng đoàn: bỏ cờ trước để không vướng chỉ mục duy nhất
    await tx.tripMember.updateMany({ where: { tripId: old.id }, data: { isLeader: false } })
    if (added.length) await tx.tripMember.createMany({ data: added.map((employeeId) => ({ tripId: old.id, employeeId, passportId: passports.get(employeeId)?.id ?? null })) })
    const leader = input.members.find((m) => m.isLeader)!
    await tx.tripMember.update({ where: { tripId_employeeId: { tripId: old.id, employeeId: leader.employeeId } }, data: { isLeader: true } })
    await audit(actor, 'trip.update', { type: 'overseas_trip', id: old.id }, {
      before: { decisionNo: old.decisionNo, departOn: k(old.departOn), returnOn: k(old.returnOn), members: [...oldIds] },
      after: { decisionNo: input.decisionNo, departOn: input.departOn, returnOn: input.returnOn, added, removed: removed.map((m) => m.employeeId) },
      tx,
    })
  })
  if (added.length) await notifyAdded(old.id, input.decisionNo, added)
  // Tính lại hợp của khoảng cũ và mới cho mọi người cũ + mới
  const from = [k(old.departOn), input.departOn].sort()[0]!
  const to = [actualReturnOn ?? k(old.returnOn), actualReturnOn ?? input.returnOn].sort().reverse()[0]!
  await recomputeMembers([...new Set([...oldIds, ...newIds])].map((employeeId) => ({ employeeId, from, to })))
  return { id: old.id }
}

export async function cancelTrip(actor: Actor, input: { id: string; reason: string }) {
  assertRole(actor, 'HR')
  const t = await db.overseasTrip.findUnique({ where: { id: input.id }, include: { members: { select: { employeeId: true } } } })
  if (!t) throw new NotFoundError()
  if (!(OPEN_STATUSES as readonly string[]).includes(t.status)) throw new BusinessError('Chuyến đã hủy hoặc đã báo cáo.')
  await db.$transaction(async (tx) => {
    await tx.overseasTrip.update({ where: { id: t.id }, data: { status: 'CANCELLED', cancelledReason: input.reason } })
    await audit(actor, 'trip.cancel', { type: 'overseas_trip', id: t.id }, { before: { status: t.status }, after: { reason: input.reason }, tx })
  })
  await notifyEmployees(
    t.members.map((m) => m.employeeId),
    { type: 'trip.cancelled', title: `Chuyến công tác ${t.decisionNo} đã hủy`, body: input.reason, link: '/me/trips' },
  )
  await recomputeMembers(t.members.map((m) => ({ employeeId: m.employeeId, from: k(t.departOn), to: k(t.actualReturnOn ?? t.returnOn) })))
}

/** HR ghi ngày về thực tế (FR-3.3). */
export async function setActualReturn(actor: Actor, input: { id: string; actualReturnOn: DateKey }) {
  assertRole(actor, 'HR')
  const t = await db.overseasTrip.findUnique({ where: { id: input.id }, include: { members: { select: { employeeId: true } } } })
  if (!t) throw new NotFoundError()
  if (!(OPEN_STATUSES as readonly string[]).includes(t.status)) throw new BusinessError('Chuyến đã hủy hoặc đã báo cáo.')
  if (input.actualReturnOn < k(t.departOn)) throw new BusinessError('Ngày về thực tế phải từ ngày đi trở đi.', { actualReturnOn: 'Phải từ ngày đi trở đi.' })
  if (input.actualReturnOn > todayKey()) throw new BusinessError('Ngày về thực tế không được sau hôm nay.', { actualReturnOn: 'Không được sau hôm nay.' })
  const before = k(t.actualReturnOn ?? t.returnOn)
  const status = statusByDate({ status: t.status, departOn: k(t.departOn), returnOn: k(t.returnOn), actualReturnOn: input.actualReturnOn }, todayKey())
  await db.$transaction(async (tx) => {
    await tx.overseasTrip.update({ where: { id: t.id }, data: { actualReturnOn: dbDate(input.actualReturnOn), status } })
    await audit(actor, 'trip.actual_return', { type: 'overseas_trip', id: t.id }, { before: { returnOn: before }, after: { actualReturnOn: input.actualReturnOn }, tx })
  })
  const [from, to] = [before, input.actualReturnOn].sort() as [DateKey, DateKey]
  await recomputeMembers(t.members.map((m) => ({ employeeId: m.employeeId, from, to })))
}

// ───────────── Người đi ─────────────

/** Chuyến của tôi (/me/trips): mọi chuyến có tên, kèm hạn nộp báo cáo và số ngày còn lại. */
export async function myTrips(actor: Actor) {
  const me = actor.employeeId
  if (!me) return []
  const [rows, rules] = await Promise.all([
    db.tripMember.findMany({
      where: { employeeId: me },
      orderBy: { trip: { departOn: 'desc' } },
      select: {
        isLeader: true,
        reportSubmittedAt: true,
        reportSummary: true,
        reportFileId: true,
        trip: { select: { id: true, decisionNo: true, purpose: true, departOn: true, returnOn: true, actualReturnOn: true, status: true, cancelledReason: true, cities: true, countries: { select: { country: { select: { nameVi: true } } } } } },
      },
    }),
    getRules(),
  ])
  const today = todayKey()
  return Promise.all(
    rows.map(async (r) => {
      const t = r.trip
      const due = reportDueOn({ returnOn: k(t.returnOn), actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null }, rules.trips.reportDueDays)
      const daysLeft = Math.round((Date.parse(due) - Date.parse(today)) / 86400_000)
      return {
        id: t.id,
        decisionNo: t.decisionNo,
        purpose: t.purpose,
        cities: t.cities,
        countries: t.countries.map((c) => c.country.nameVi),
        departOn: k(t.departOn),
        returnOn: k(t.actualReturnOn ?? t.returnOn),
        status: displayStatus(t, rules.trips.reportDueDays),
        cancelledReason: t.cancelledReason,
        isLeader: r.isLeader,
        reportDueOn: due,
        daysLeft,
        submittedAt: r.reportSubmittedAt,
        summary: r.reportSummary,
        file: await fileMeta(actor, r.reportFileId),
        canSubmit: t.status === 'RETURNED',
      }
    }),
  )
}

/** Nộp báo cáo sau chuyến (FR-3.6); khi mọi người đã nộp → REPORTED. Nộp lại được khi chuyến còn ở “Đã về”. */
export async function submitTripReport(actor: Actor, input: { tripId: string; fileId: string; summary?: string | null }) {
  const me = actor.employeeId
  if (!me) throw new ForbiddenError()
  const m = await db.tripMember.findUnique({ where: { tripId_employeeId: { tripId: input.tripId, employeeId: me } }, include: { trip: { select: { status: true, decisionNo: true } } } })
  if (!m) throw new ForbiddenError()
  if (m.trip.status !== 'RETURNED') throw new BusinessError(m.trip.status === 'REPORTED' ? 'Chuyến đã hoàn tất báo cáo.' : 'Chỉ nộp báo cáo sau khi chuyến đã về.')
  await assertOwnUpload(actor, input.fileId, 'trip-report')
  const done = await db.$transaction(async (tx) => {
    await tx.tripMember.update({ where: { tripId_employeeId: { tripId: input.tripId, employeeId: me } }, data: { reportFileId: input.fileId, reportSummary: input.summary ?? null, reportSubmittedAt: new Date() } })
    const left = await tx.tripMember.count({ where: { tripId: input.tripId, reportSubmittedAt: null } })
    if (!left) await tx.overseasTrip.update({ where: { id: input.tripId }, data: { status: 'REPORTED' } })
    await audit(actor, 'trip.report', { type: 'overseas_trip', id: input.tripId }, { after: { employeeId: me, resubmit: !!m.reportSubmittedAt }, tx })
    return !left
  })
  return { decisionNo: m.trip.decisionNo, allReported: done }
}

// ───────────── Job ─────────────

/**
 * Phần “chuyến công tác” của daily-alerts: chuyển trạng thái theo ngày (PLANNED → ONGOING → RETURNED),
 * mail nhắc nộp báo cáo khi chuyến về; quá hạn → nhắc người đi + báo HR (mỗi mốc một lần).
 */
export async function tripDailySweep(today: DateKey = todayKey()) {
  const rules = await getRules()
  const trips = await db.overseasTrip.findMany({
    where: { status: { in: [...OPEN_STATUSES] } },
    include: { countries: { select: { country: { select: { nameVi: true } } } }, members: { where: { reportSubmittedAt: null }, select: { employeeId: true, employee: { select: { fullName: true } } } } },
  })
  let changed = 0
  let mails = 0
  const hr = await usersWithRole('HR')
  for (const t of trips) {
    const next = statusByDate({ status: t.status, departOn: k(t.departOn), returnOn: k(t.returnOn), actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null }, today)
    if (next !== t.status) {
      await db.overseasTrip.updateMany({ where: { id: t.id, status: t.status }, data: { status: next } })
      await audit(null, 'trip.status', { type: 'overseas_trip', id: t.id }, { before: { status: t.status }, after: { status: next } })
      changed++
    }
    if (next !== 'RETURNED' || !t.members.length) continue
    const due = reportDueOn({ returnOn: k(t.returnOn), actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null }, rules.trips.reportDueDays)
    const overdue = due < today
    const countries = t.countries.map((c) => c.country.nameVi).join(', ')
    const link = '/me/trips'
    const users = await usersOfEmployees(t.members.map((m) => m.employeeId))
    for (const u of users) {
      const id = await enqueueEmail({
        template: 'trip-report-due',
        to: u.email,
        dedupeKey: `trip-report:${t.id}:${u.employeeId}:${overdue ? 'overdue' : 'due'}`,
        data: {
          ho_ten: u.name,
          so_quyet_dinh: t.decisionNo,
          quoc_gia: countries,
          noi_dung: overdue ? 'Báo cáo kết quả chuyến đi đã quá hạn nộp — vui lòng nộp ngay.' : 'Vui lòng nộp báo cáo kết quả chuyến đi (file và tóm tắt).',
          han: fmtDateKey(due),
          link: appUrl(link),
        },
      })
      if (id) {
        mails++
        await notify([u.id], { type: 'trip.report_due', title: `${overdue ? 'Quá hạn' : 'Hạn'} nộp báo cáo chuyến ${t.decisionNo} — ${fmtDateKey(due)}`, link })
      }
    }
    if (overdue) {
      const names = t.members.map((m) => m.employee.fullName).join(', ')
      for (const u of hr) {
        const id = await enqueueEmail({
          template: 'trip-report-due',
          to: u.email,
          dedupeKey: `trip-report-hr:${t.id}:${u.id}`,
          data: { ho_ten: u.name, so_quyet_dinh: t.decisionNo, quoc_gia: countries, noi_dung: `Còn ${t.members.length} người chưa nộp báo cáo: ${names}.`, han: fmtDateKey(due), link: appUrl(`/trips/${t.id}`) },
        })
        if (id) {
          mails++
          await notify([u.id], { type: 'trip.report_overdue', title: `Chuyến ${t.decisionNo}: ${t.members.length} người quá hạn nộp báo cáo`, link: `/trips/${t.id}` })
        }
      }
    }
  }
  return { changed, mails }
}

// ───────────── Dashboard, hồ sơ, xuất ─────────────

/** “Đang ở nước ngoài hôm nay” (FR-3.7). */
export async function abroadToday(today: DateKey = todayKey()) {
  const d = dbDate(today)
  const rows = await db.tripMember.findMany({
    where: { trip: { status: { not: 'CANCELLED' }, departOn: { lte: d }, OR: [{ actualReturnOn: { gte: d } }, { actualReturnOn: null, returnOn: { gte: d } }] } },
    select: { employee: { select: { id: true, fullName: true, orgUnit: { select: { name: true } } } }, trip: { select: { id: true, decisionNo: true, returnOn: true, actualReturnOn: true, countries: { select: { country: { select: { nameVi: true } } } } } } },
  })
  return rows.map((r) => ({ employee: r.employee, tripId: r.trip.id, decisionNo: r.trip.decisionNo, returnOn: k(r.trip.actualReturnOn ?? r.trip.returnOn), countries: r.trip.countries.map((c) => c.country.nameVi) }))
}

/** Tab Công tác trong hồ sơ (chỉ xem). */
export async function employeeTrips(actor: Actor, employeeId: string) {
  await loadEmployeeAccess(actor, employeeId)
  // Ma trận quyền (Backend Schema 5): quản lý trực tiếp không đọc dữ liệu công tác
  if (actor.employeeId !== employeeId && !hasRole(actor, 'HR', 'LEADER')) return null
  const rules = await getRules()
  const rows = await db.tripMember.findMany({
    where: { employeeId },
    orderBy: { trip: { departOn: 'desc' } },
    select: { isLeader: true, reportSubmittedAt: true, trip: { select: { id: true, decisionNo: true, purpose: true, departOn: true, returnOn: true, actualReturnOn: true, status: true, countries: { select: { country: { select: { nameVi: true } } } } } } },
  })
  return rows.map((r) => ({
    id: r.trip.id,
    decisionNo: r.trip.decisionNo,
    purpose: r.trip.purpose,
    countries: r.trip.countries.map((c) => c.country.nameVi),
    departOn: k(r.trip.departOn),
    returnOn: k(r.trip.actualReturnOn ?? r.trip.returnOn),
    status: displayStatus(r.trip, rules.trips.reportDueDays),
    isLeader: r.isLeader,
    reported: !!r.reportSubmittedAt,
  }))
}

/** Xuất Excel sổ công tác (mỗi người đi một dòng). */
export async function tripExportRows(actor: Actor, f: { year?: number; tab: TripTab }) {
  if (!hasRole(actor, 'HR', 'LEADER')) throw new ForbiddenError()
  const and: object[] = [TAB_WHERE[f.tab]]
  if (f.year) and.push({ departOn: { gte: dbDate(`${f.year}-01-01`), lte: dbDate(`${f.year}-12-31`) } })
  const rows = await db.tripMember.findMany({
    where: { trip: { AND: and } },
    orderBy: [{ trip: { departOn: 'desc' } }, { isLeader: 'desc' }],
    select: {
      isLeader: true,
      reportSubmittedAt: true,
      employee: { select: { code: true, fullName: true, orgUnit: { select: { name: true } } } },
      trip: { select: { decisionNo: true, decisionDate: true, purpose: true, hostOrganization: true, departOn: true, returnOn: true, actualReturnOn: true, status: true, fundingSource: true, countries: { select: { country: { select: { nameVi: true } } } } } },
    },
  })
  return rows
}

export const tripDueLabel = (due: DateKey, today = todayKey()) => (due < today ? `quá hạn ${Math.round((Date.parse(today) - Date.parse(due)) / 86400_000)} ngày` : `còn ${Math.round((Date.parse(due) - Date.parse(today)) / 86400_000)} ngày`)
