import { db } from '@/server/db'
import { Prisma } from '@/generated/prisma/client'
import { audit } from '@/server/audit'
import { assertRole, BusinessError, NotFoundError, type Actor } from '@/server/actor'
import type { AwardTypeInput, CatalogKind, CountryInput, LateReasonInput, UnionOrgInput } from '@/lib/schemas/catalog'

/**
 * M9 — Danh mục (App Flow 8): tổ chức đoàn thể, danh hiệu (kèm tiêu chí gợi ý thi đua), nhóm lý do trễ, quốc gia.
 * Mục đã được dùng thì chỉ ẩn (is_active = false), không xóa; mục chưa dùng xóa được.
 */
export async function listCatalogs(actor: Actor) {
  assertRole(actor, 'ADMIN')
  const [unions, awards, reasons, countries] = await Promise.all([
    db.unionOrganization.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { memberships: true } } } }),
    db.awardType.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { awards: true } }, requires: { select: { name: true } } } }),
    db.lateReason.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { explanations: true } } } }),
    db.country.findMany({ orderBy: { nameVi: 'asc' }, include: { _count: { select: { trips: true } } } }),
  ])
  return {
    unions: unions.map(({ _count, ...u }) => ({ ...u, used: _count.memberships })),
    awards: awards.map(({ _count, requires, ...a }) => ({ ...a, requiresName: requires?.name ?? null, used: _count.awards })),
    reasons: reasons.map(({ _count, ...r }) => ({ ...r, used: _count.explanations })),
    countries: countries.map(({ _count, ...c }) => ({ ...c, used: _count.trips })),
  }
}

const pick = <T extends object>(o: T | null, keys: (keyof T)[]) => (o ? Object.fromEntries(keys.map((k) => [k, o[k]])) : null)

export async function upsertUnionOrg(actor: Actor, input: UnionOrgInput) {
  assertRole(actor, 'ADMIN')
  const keys: (keyof UnionOrgInput)[] = ['code', 'name', 'isParty', 'genderRestriction', 'maxAgeYears', 'sortOrder', 'isActive']
  const { id, ...data } = input
  if (!id) {
    const row = await db.unionOrganization.create({ data })
    await audit(actor, 'catalog.union.create', { type: 'union_organization', id: row.id }, { after: pick(input, keys) })
    return row.id
  }
  const before = await db.unionOrganization.findUnique({ where: { id } })
  if (!before) throw new NotFoundError()
  // Mã và “là tổ chức Đảng” quyết định quyền xem (party.view) → không đổi sau khi tạo
  if (before.code !== data.code || before.isParty !== data.isParty) throw new BusinessError('Không đổi được mã và loại tổ chức (Đảng) sau khi tạo.', { code: 'Giữ nguyên mã đã tạo.' })
  if (data.genderRestriction && data.genderRestriction !== before.genderRestriction) {
    const wrong = await db.membership.count({ where: { organizationId: id, status: 'ACTIVE', employee: { gender: { not: data.genderRestriction } } } })
    if (wrong) throw new BusinessError(`Có ${wrong} thành viên đang sinh hoạt không thuộc giới tính này.`, { genderRestriction: 'Không áp dụng được giới hạn này.' })
  }
  await db.unionOrganization.update({ where: { id }, data })
  await audit(actor, 'catalog.union.update', { type: 'union_organization', id }, { before: pick(before as unknown as UnionOrgInput, keys), after: pick(input, keys) })
  return id
}

export async function upsertAwardType(actor: Actor, input: AwardTypeInput) {
  assertRole(actor, 'ADMIN')
  const { id, eligibilityRule, ...rest } = input
  const rule = eligibilityRule ? Object.fromEntries(Object.entries(eligibilityRule).filter(([, v]) => v != null)) : null
  if (input.requiresAwardTypeId) {
    const req = await db.awardType.findUnique({ where: { id: input.requiresAwardTypeId }, select: { requiresAwardTypeId: true } })
    if (!req) throw new BusinessError('Danh hiệu yêu cầu không tồn tại.', { requiresAwardTypeId: 'Chọn lại.' })
    if (id && req.requiresAwardTypeId === id) throw new BusinessError('Hai danh hiệu không thể yêu cầu lẫn nhau.', { requiresAwardTypeId: 'Chọn danh hiệu khác.' })
  }
  if (!id) {
    const row = await db.awardType.create({ data: { ...rest, eligibilityRule: rule ?? Prisma.DbNull } })
    await audit(actor, 'catalog.award_type.create', { type: 'award_type', id: row.id }, { after: { ...rest, eligibilityRule: rule } })
    return row.id
  }
  const before = await db.awardType.findUnique({ where: { id }, include: { _count: { select: { awards: true } } } })
  if (!before) throw new NotFoundError()
  if (before._count.awards && (before.cycle !== input.cycle || before.code !== input.code))
    throw new BusinessError('Danh hiệu đã có quyết định khen thưởng — không đổi được mã và chu kỳ.', { cycle: 'Giữ nguyên chu kỳ.' })
  // eligibilityRule = null → xóa tiêu chí (giao diện báo “Chưa cấu hình tiêu chí”)
  await db.awardType.update({ where: { id }, data: { ...rest, eligibilityRule: rule ?? Prisma.DbNull } })
  await audit(actor, 'catalog.award_type.update', { type: 'award_type', id }, {
    before: { name: before.name, cycle: before.cycle, target: before.target, requiresAwardTypeId: before.requiresAwardTypeId, eligibilityRule: before.eligibilityRule, isActive: before.isActive },
    after: { name: input.name, cycle: input.cycle, target: input.target, requiresAwardTypeId: input.requiresAwardTypeId, eligibilityRule: rule, isActive: input.isActive },
  })
  return id
}

export async function upsertLateReason(actor: Actor, input: LateReasonInput) {
  assertRole(actor, 'ADMIN')
  const { isNew, ...data } = input
  const before = await db.lateReason.findUnique({ where: { code: data.code } })
  if (isNew && before) throw new BusinessError('Mã lý do đã tồn tại.', { code: 'Mã đã tồn tại.' })
  if (!isNew && !before) throw new NotFoundError()
  await db.lateReason.upsert({ where: { code: data.code }, create: data, update: data })
  await audit(actor, isNew ? 'catalog.late_reason.create' : 'catalog.late_reason.update', { type: 'late_reason', id: data.code }, { before: before ? pick(before, ['name', 'requiresActualTime', 'sortOrder', 'isActive']) : null, after: data })
  return data.code
}

export async function upsertCountry(actor: Actor, input: CountryInput) {
  assertRole(actor, 'ADMIN')
  const { isNew, ...data } = input
  const before = await db.country.findUnique({ where: { code: data.code } })
  if (isNew && before) throw new BusinessError('Mã quốc gia đã tồn tại.', { code: 'Mã đã tồn tại.' })
  if (!isNew && !before) throw new NotFoundError()
  await db.country.upsert({ where: { code: data.code }, create: data, update: data })
  await audit(actor, isNew ? 'catalog.country.create' : 'catalog.country.update', { type: 'country', id: data.code }, { before: before ? pick(before, ['nameVi', 'isActive']) : null, after: data })
  return data.code
}

/** Xóa mục chưa được dùng; đã dùng → yêu cầu ẩn. */
export async function deleteCatalogItem(actor: Actor, kind: CatalogKind, id: string) {
  assertRole(actor, 'ADMIN')
  const used = {
    unions: () => db.membership.count({ where: { organizationId: id } }).then(async (n) => n + (await db.userPermission.count({ where: { organizationId: id } }))),
    awards: () => db.award.count({ where: { awardTypeId: id } }).then(async (n) => n + (await db.awardType.count({ where: { requiresAwardTypeId: id } }))),
    reasons: () => db.lateExplanation.count({ where: { reasonCode: id } }),
    countries: () => db.tripCountry.count({ where: { countryCode: id } }),
  }[kind]
  if ((await used()) > 0) throw new BusinessError('Mục này đã được dùng — hãy ẩn thay vì xóa để giữ dữ liệu cũ.')
  const del = {
    unions: () => db.unionOrganization.delete({ where: { id } }),
    awards: () => db.awardType.delete({ where: { id } }),
    reasons: () => db.lateReason.delete({ where: { code: id } }),
    countries: () => db.country.delete({ where: { code: id } }),
  }[kind]
  await del().catch(() => {
    throw new NotFoundError()
  })
  await audit(actor, 'catalog.delete', { type: kind, id })
}
