import { db } from '@/server/db'

export type Role = 'EMPLOYEE' | 'MANAGER' | 'HR' | 'LEADER' | 'ADMIN'
export type Permission = 'PII_VIEW' | 'PARTY_VIEW'

/** Backend Schema 4.2 — dựng lại từ CSDL theo phiên, không tin dữ liệu client. */
export type Actor = {
  userId: string
  email: string
  name: string
  employeeId: string | null
  employeeCode: string | null
  orgUnitName: string | null
  avatarFileId: string | null
  roles: Set<Role>
  permissions: Set<Permission>
  /** union_organizations.id mà người này là cán bộ phụ trách */
  unionOfficerOf: string[]
  /** path của các org_units mà employeeId là manager_employee_id */
  managedUnitPaths: string[]
  mustChangePassword: boolean
  profileReviewedAt: Date | null
  welcomeSkips: number
}

export async function loadActor(userId: string): Promise<Actor | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      roles: true,
      permissions: true,
      employee: { select: { id: true, code: true, fullName: true, avatarFileId: true, profileReviewedAt: true, welcomeSkips: true, status: true, orgUnit: { select: { name: true } } } },
    },
  })
  if (!user || !user.isActive) return null
  const roles = new Set<Role>(user.roles.map((r) => r.role))
  let managedUnitPaths: string[] = []
  if (user.employee) {
    roles.add('EMPLOYEE')
    const units = await db.orgUnit.findMany({ where: { managerEmployeeId: user.employee.id, isActive: true }, select: { path: true } })
    managedUnitPaths = units.map((u) => u.path)
    if (managedUnitPaths.length) roles.add('MANAGER')
  }
  const permissions = new Set<Permission>()
  const unionOfficerOf: string[] = []
  for (const p of user.permissions) {
    if (p.permission === 'UNION_OFFICER') {
      if (p.organizationId) unionOfficerOf.push(p.organizationId)
    } else permissions.add(p.permission)
  }
  return {
    userId: user.id,
    email: user.email,
    name: user.employee?.fullName ?? user.name,
    employeeId: user.employee?.id ?? null,
    employeeCode: user.employee?.code ?? null,
    orgUnitName: user.employee?.orgUnit.name ?? null,
    avatarFileId: user.employee?.avatarFileId ?? null,
    roles,
    permissions,
    unionOfficerOf,
    managedUnitPaths,
    mustChangePassword: user.mustChangePassword,
    profileReviewedAt: user.employee?.profileReviewedAt ?? null,
    welcomeSkips: user.employee?.welcomeSkips ?? 0,
  }
}

export function hasRole(actor: Actor, ...roles: Role[]): boolean {
  return roles.some((r) => actor.roles.has(r))
}

export function hasPermission(actor: Actor, p: Permission): boolean {
  return actor.permissions.has(p)
}

/** Lỗi quyền dùng chung cho service: action/route chuyển thành 403. */
export class ForbiddenError extends Error {
  constructor(message = 'Bạn không có quyền thực hiện thao tác này.') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Không tìm thấy dữ liệu.') {
    super(message)
    this.name = 'NotFoundError'
  }
}

/** Nghiệp vụ không hợp lệ (thông điệp hiển thị được cho người dùng). */
export class BusinessError extends Error {
  constructor(
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message)
    this.name = 'BusinessError'
  }
}

export function assertRole(actor: Actor, ...roles: Role[]) {
  if (!hasRole(actor, ...roles)) throw new ForbiddenError()
}

/** Điều kiện Prisma: nhân viên trong phạm vi quản lý (path LIKE managedPath%), trừ chính mình. */
export function scopeEmployeeWhere(actor: Actor) {
  return {
    orgUnit: { OR: actor.managedUnitPaths.map((p) => ({ path: { startsWith: p } })) },
    ...(actor.employeeId ? { id: { not: actor.employeeId } } : {}),
  }
}

/** Nhân viên có nằm trong phạm vi quản lý của actor (không tính chính actor)? */
export async function isInManagedScope(actor: Actor, employeeId: string): Promise<boolean> {
  if (!actor.managedUnitPaths.length) return false
  // AND để điều kiện id của scope (loại chính mình) không ghi đè id cần kiểm tra
  return (await db.employee.count({ where: { AND: [{ id: employeeId }, scopeEmployeeWhere(actor)] } })) > 0
}

/** HR, LEADER xem tất cả; MANAGER xem trong phạm vi; còn lại chỉ chính mình. */
export function employeeReadWhere(actor: Actor) {
  if (hasRole(actor, 'HR', 'LEADER')) return {}
  if (actor.managedUnitPaths.length)
    return { OR: [scopeEmployeeWhere(actor), ...(actor.employeeId ? [{ id: actor.employeeId }] : [])] }
  return { id: actor.employeeId ?? '00000000-0000-0000-0000-000000000000' }
}
