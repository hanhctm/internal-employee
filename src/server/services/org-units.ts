import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, NotFoundError, assertRole, type Actor } from '@/server/actor'
import { sortTree } from '@/server/services/employees'
import { dbDate, todayKey } from '@/lib/time'
import type { OrgUnitInput } from '@/lib/schemas/employees'

/** Cây đơn vị cho /admin/org-units (ADMIN ghi; HR đọc). */
export async function orgTree(actor: Actor) {
  assertRole(actor, 'ADMIN', 'HR')
  const today = dbDate(todayKey())
  const [units, counts] = await Promise.all([
    db.orgUnit.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        parentId: true,
        path: true,
        sortOrder: true,
        isActive: true,
        manager: { select: { id: true, code: true, fullName: true } },
        shiftAssignments: {
          where: { effectiveFrom: { lte: today }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }] },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
          select: { shift: { select: { name: true } } },
        },
      },
    }),
    db.employee.groupBy({ by: ['orgUnitId'], where: { status: 'ACTIVE' }, _count: true }),
  ])
  return sortTree(units).map((u) => ({
    id: u.id,
    code: u.code,
    name: u.name,
    parentId: u.parentId,
    sortOrder: u.sortOrder,
    isActive: u.isActive,
    depth: u.path.split('/').filter(Boolean).length - 1,
    manager: u.manager,
    shift: u.shiftAssignments[0]?.shift.name ?? null,
    headcount: counts.find((c) => c.orgUnitId === u.id)?._count ?? 0,
  }))
}

/** Nhân viên đang làm việc để chọn làm quản lý. */
export async function managerOptions(actor: Actor) {
  assertRole(actor, 'ADMIN', 'HR')
  return db.employee.findMany({
    where: { status: 'ACTIVE' },
    orderBy: [{ fullName: 'asc' }],
    select: { id: true, code: true, fullName: true, position: true, orgUnit: { select: { name: true } } },
  })
}

function cycleMessage(e: unknown): string | null {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.includes('tạo vòng lặp') ? 'Không thể chọn đơn vị con của chính nó làm đơn vị cha.' : null
}

export async function upsertOrgUnit(actor: Actor, input: OrgUnitInput) {
  assertRole(actor, 'ADMIN')
  const dup = await db.orgUnit.findFirst({ where: { code: input.code, ...(input.id ? { id: { not: input.id } } : {}) }, select: { id: true } })
  if (dup) throw new BusinessError('Mã đơn vị đã tồn tại.', { code: 'Mã đơn vị đã tồn tại.' })
  if (input.managerEmployeeId) {
    const m = await db.employee.findUnique({ where: { id: input.managerEmployeeId }, select: { status: true } })
    if (!m || m.status !== 'ACTIVE') throw new BusinessError('Quản lý phải là nhân viên đang làm việc.', { managerEmployeeId: 'Chọn nhân viên đang làm việc.' })
  }
  if (input.parentId) {
    const p = await db.orgUnit.findUnique({ where: { id: input.parentId }, select: { isActive: true } })
    if (!p || !p.isActive) throw new BusinessError('Đơn vị cha không hợp lệ.', { parentId: 'Chọn đơn vị đang hoạt động.' })
  }
  const data = {
    code: input.code,
    name: input.name,
    parentId: input.parentId ?? null,
    managerEmployeeId: input.managerEmployeeId ?? null,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
  }
  try {
    if (!input.id) {
      // Chỉ cho 1 gốc
      if (!data.parentId && (await db.orgUnit.count({ where: { parentId: null } }))) throw new BusinessError('Đã có đơn vị gốc. Chọn đơn vị cha.', { parentId: 'Chọn đơn vị cha.' })
      const u = await db.orgUnit.create({ data, select: { id: true } })
      await audit(actor, 'org_unit.create', { type: 'org_unit', id: u.id }, { after: data })
      return u.id
    }
    const before = await db.orgUnit.findUnique({ where: { id: input.id } })
    if (!before) throw new NotFoundError()
    if (!before.parentId && data.parentId) throw new BusinessError('Không thể chuyển đơn vị gốc.')
    if (before.parentId && !data.parentId) throw new BusinessError('Chọn đơn vị cha.', { parentId: 'Chọn đơn vị cha.' })
    if (before.isActive && !data.isActive) await assertCanDeactivate(input.id)
    await db.orgUnit.update({ where: { id: input.id }, data })
    await audit(actor, 'org_unit.update', { type: 'org_unit', id: input.id }, {
      before: { code: before.code, name: before.name, parentId: before.parentId, managerEmployeeId: before.managerEmployeeId, sortOrder: before.sortOrder, isActive: before.isActive },
      after: data,
    })
    return input.id
  } catch (e) {
    const m = cycleMessage(e)
    if (m) throw new BusinessError(m, { parentId: m })
    throw e
  }
}

/** Kéo-thả: chỉ đổi cha (trigger CSDL chặn vòng lặp và cập nhật path cây con). */
export async function moveOrgUnit(actor: Actor, id: string, parentId: string) {
  assertRole(actor, 'ADMIN')
  const u = await db.orgUnit.findUnique({ where: { id } })
  if (!u) throw new NotFoundError()
  if (!u.parentId) throw new BusinessError('Không thể chuyển đơn vị gốc.')
  if (u.parentId === parentId) return
  try {
    await db.orgUnit.update({ where: { id }, data: { parentId } })
  } catch (e) {
    const m = cycleMessage(e)
    if (m) throw new BusinessError(m)
    throw e
  }
  await audit(actor, 'org_unit.move', { type: 'org_unit', id }, { before: { parentId: u.parentId }, after: { parentId } })
}

/** “Không xóa đơn vị còn nhân viên” — áp dụng cho ngưng hoạt động. */
async function assertCanDeactivate(id: string) {
  const u = await db.orgUnit.findUniqueOrThrow({ where: { id }, select: { path: true, parentId: true } })
  if (!u.parentId) throw new BusinessError('Không thể ngưng đơn vị gốc.')
  const [emps, kids] = await Promise.all([
    db.employee.count({ where: { status: 'ACTIVE', orgUnitId: id } }),
    db.orgUnit.count({ where: { isActive: true, parentId: id } }),
  ])
  if (emps) throw new BusinessError(`Đơn vị còn ${emps} nhân viên đang làm việc. Chuyển nhân viên sang đơn vị khác trước.`)
  if (kids) throw new BusinessError('Đơn vị còn đơn vị con đang hoạt động.')
}
