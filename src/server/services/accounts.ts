import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasRole, type Actor } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { fmtDate } from '@/lib/time'
import type { CreateUserInput } from '@/lib/schemas/auth'

const ACTIVATION_DAYS = 7
const sha = (t: string) => createHash('sha256').update(t).digest('hex')
const ACT_PREFIX = 'activate:'

// ───────────── Kích hoạt tài khoản ─────────────

/** Tạo token kích hoạt (hạn 7 ngày), lưu băm trong bảng verifications, gửi mail. Token cũ của người này bị hủy. */
export async function sendActivation(userId: string, actor: Actor | null): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) throw new NotFoundError()
  await db.verification.deleteMany({ where: { value: userId, identifier: { startsWith: ACT_PREFIX } } })
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + ACTIVATION_DAYS * 86_400_000)
  const v = await db.verification.create({ data: { id: randomUUID(), identifier: ACT_PREFIX + sha(token), value: userId, expiresAt } })
  await enqueueEmail({
    template: 'account-activation',
    to: user.email,
    data: { ho_ten: user.name, email: user.email, han: fmtDate(expiresAt), link: appUrl(`/activate/${token}`) },
    dedupeKey: `activation:${v.id}`,
  })
  if (actor) await audit(actor, 'user.send_activation', { type: 'user', id: userId })
}

export async function getActivation(token: string): Promise<{ userId: string; name: string; email: string } | null> {
  const v = await db.verification.findFirst({ where: { identifier: ACT_PREFIX + sha(token) } })
  if (!v || v.expiresAt < new Date()) return null
  const user = await db.user.findUnique({ where: { id: v.value }, select: { id: true, name: true, email: true, isActive: true } })
  if (!user?.isActive) return null
  return { userId: user.id, name: user.name, email: user.email }
}

/** Đặt mật khẩu lần đầu bằng token kích hoạt. Token dùng 1 lần. Trả email để tự đăng nhập. */
export async function activateAccount(token: string, password: string): Promise<string> {
  const info = await getActivation(token)
  if (!info) throw new BusinessError('Liên kết đã hết hạn. Vui lòng liên hệ phòng Nhân sự để được gửi lại.')
  const hash = await hashPassword(password)
  await db.$transaction(async (tx) => {
    const deleted = await tx.verification.deleteMany({ where: { identifier: ACT_PREFIX + sha(token) } })
    if (deleted.count === 0) throw new BusinessError('Liên kết đã hết hạn. Vui lòng liên hệ phòng Nhân sự để được gửi lại.')
    const acc = await tx.account.findFirst({ where: { userId: info.userId, providerId: 'credential' } })
    if (acc) await tx.account.update({ where: { id: acc.id }, data: { password: hash } })
    else await tx.account.create({ data: { id: randomUUID(), userId: info.userId, accountId: info.userId, providerId: 'credential', password: hash } })
    await tx.user.update({ where: { id: info.userId }, data: { emailVerified: true, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null } })
    await audit({ userId: info.userId }, 'user.activate', { type: 'user', id: info.userId }, { tx })
  })
  return info.email
}

// ───────────── Tài khoản cá nhân ─────────────

export async function markPasswordChanged(actor: Actor) {
  await db.user.update({ where: { id: actor.userId }, data: { mustChangePassword: false } })
  await audit(actor, 'auth.change_password', { type: 'user', id: actor.userId })
}

export async function getEmailOptOut(actor: Actor) {
  const u = await db.user.findUnique({ where: { id: actor.userId }, select: { emailOptOut: true } })
  return u?.emailOptOut ?? false
}

export async function setEmailOptOut(actor: Actor, value: boolean) {
  await db.user.update({ where: { id: actor.userId }, data: { emailOptOut: value } })
}

export async function resetLoginCounters(email: string) {
  await db.user.updateMany({ where: { email }, data: { failedLoginCount: 0, lockedUntil: null, mustChangePassword: false } })
}

// ───────────── Quản trị tài khoản (/admin/users) ─────────────

export type UserListFilter = { q?: string; role?: string; status?: 'active' | 'locked' | 'pending'; page?: number; pageSize?: number }

export async function listUsers(actor: Actor, f: UserListFilter) {
  assertRole(actor, 'ADMIN', 'HR')
  const page = Math.max(1, f.page ?? 1)
  const pageSize = f.pageSize ?? 25
  const q = f.q?.trim()
  const where = {
    AND: [
      q ? { OR: [{ email: { contains: q, mode: 'insensitive' as const } }, { name: { contains: q, mode: 'insensitive' as const } }, { employee: { code: { contains: q, mode: 'insensitive' as const } } }] } : {},
      f.role && ['HR', 'LEADER', 'ADMIN'].includes(f.role) ? { roles: { some: { role: f.role as 'HR' | 'LEADER' | 'ADMIN' } } } : {},
      f.status === 'active' ? { isActive: true, accounts: { some: {} } } : {},
      f.status === 'locked' ? { isActive: false } : {},
      f.status === 'pending' ? { accounts: { none: {} }, isActive: true } : {},
    ],
  }
  const [total, rows] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        roles: true,
        permissions: { include: { organization: { select: { code: true, name: true } } } },
        employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } },
        _count: { select: { accounts: true } },
      },
    }),
  ])
  return {
    total,
    page,
    pageSize,
    rows: rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.employee?.fullName ?? u.name,
      employee: u.employee ? { id: u.employee.id, code: u.employee.code, unit: u.employee.orgUnit.name } : null,
      roles: u.roles.map((r) => r.role),
      permissions: u.permissions.map((p) => ({ id: p.id, permission: p.permission, organization: p.organization?.name ?? null, reason: p.reason })),
      isActive: u.isActive,
      activated: u._count.accounts > 0,
      lockedUntil: u.lockedUntil,
      lastLoginAt: u.lastLoginAt,
    })),
  }
}

/** Nhân viên chưa có tài khoản (để gán khi tạo tài khoản). */
export async function employeesWithoutAccount(actor: Actor) {
  assertRole(actor, 'ADMIN', 'HR')
  return db.employee.findMany({
    where: { user: null, status: 'ACTIVE' },
    select: { id: true, code: true, fullName: true, emailWork: true, orgUnit: { select: { name: true } } },
    orderBy: { code: 'asc' },
    take: 500,
  })
}

export async function createUser(actor: Actor, input: CreateUserInput, opts: { sendMail?: boolean } = {}): Promise<string> {
  assertRole(actor, 'ADMIN', 'HR')
  // HR chỉ được tạo tài khoản EMPLOYEE (gắn nhân viên, không vai trò bổ sung)
  if (!hasRole(actor, 'ADMIN') && (input.roles.length > 0 || !input.employeeId)) throw new ForbiddenError('Cán bộ Nhân sự chỉ tạo được tài khoản nhân viên.')
  if (await db.user.findUnique({ where: { email: input.email } })) throw new BusinessError('Email đã có tài khoản.', { email: 'Email đã có tài khoản.' })
  if (input.employeeId) {
    const emp = await db.employee.findUnique({ where: { id: input.employeeId }, include: { user: true } })
    if (!emp) throw new NotFoundError('Không tìm thấy nhân viên.')
    if (emp.user) throw new BusinessError('Nhân viên này đã có tài khoản.', { employeeId: 'Nhân viên này đã có tài khoản.' })
  }
  const id = randomUUID()
  await db.user.create({
    data: {
      id,
      email: input.email,
      name: input.name,
      employeeId: input.employeeId ?? null,
      mustChangePassword: false,
      roles: { create: input.roles.map((role) => ({ role })) },
    },
  })
  await audit(actor, 'user.create', { type: 'user', id }, { after: { email: input.email, employeeId: input.employeeId ?? null, roles: input.roles } })
  // Nhập hàng loạt có thể tạo tài khoản trước, gửi mail kích hoạt sau (“Gửi lại mail kích hoạt”)
  if (opts.sendMail !== false) await sendActivation(id, null)
  return id
}

export async function setRoles(actor: Actor, userId: string, roles: ('HR' | 'LEADER' | 'ADMIN')[]) {
  assertRole(actor, 'ADMIN')
  const before = await db.userRole.findMany({ where: { userId } })
  if (userId === actor.userId && !roles.includes('ADMIN')) throw new BusinessError('Không thể tự bỏ vai trò ADMIN của chính mình.')
  await db.$transaction([db.userRole.deleteMany({ where: { userId } }), db.userRole.createMany({ data: roles.map((role) => ({ userId, role })) })])
  await audit(actor, 'user.set_roles', { type: 'user', id: userId }, { before: { roles: before.map((r) => r.role) }, after: { roles } })
}

export async function grantPermission(
  actor: Actor,
  input: { userId: string; permission: 'PII_VIEW' | 'PARTY_VIEW' | 'UNION_OFFICER'; organizationId?: string | null; reason: string },
) {
  assertRole(actor, 'ADMIN')
  if (input.permission === 'UNION_OFFICER' && !input.organizationId) throw new BusinessError('Chọn tổ chức đoàn thể phụ trách.', { organizationId: 'Chọn tổ chức đoàn thể phụ trách.' })
  const exists = await db.userPermission.findFirst({
    where: { userId: input.userId, permission: input.permission, organizationId: input.permission === 'UNION_OFFICER' ? input.organizationId : null },
  })
  if (exists) throw new BusinessError('Người dùng đã có quyền này.')
  const p = await db.userPermission.create({
    data: {
      userId: input.userId,
      permission: input.permission,
      organizationId: input.permission === 'UNION_OFFICER' ? input.organizationId! : null,
      grantedBy: actor.userId,
      reason: input.reason,
    },
  })
  await audit(actor, 'user.grant_permission', { type: 'user', id: input.userId }, { after: { permission: input.permission, organizationId: p.organizationId, reason: input.reason } })
}

export async function revokePermission(actor: Actor, permissionId: string) {
  assertRole(actor, 'ADMIN')
  const p = await db.userPermission.findUnique({ where: { id: permissionId } })
  if (!p) throw new NotFoundError()
  await db.userPermission.delete({ where: { id: permissionId } })
  await audit(actor, 'user.revoke_permission', { type: 'user', id: p.userId }, { before: { permission: p.permission, organizationId: p.organizationId } })
}

export async function setUserActive(actor: Actor, userId: string, active: boolean) {
  assertRole(actor, 'ADMIN')
  if (userId === actor.userId) throw new BusinessError('Không thể tự khóa tài khoản của chính mình.')
  await db.user.update({ where: { id: userId }, data: { isActive: active, ...(active ? { failedLoginCount: 0, lockedUntil: null } : {}) } })
  if (!active) await db.session.deleteMany({ where: { userId } })
  await audit(actor, active ? 'user.unlock' : 'user.lock', { type: 'user', id: userId })
}

export async function resendActivation(actor: Actor, userId: string) {
  assertRole(actor, 'ADMIN', 'HR')
  const u = await db.user.findUnique({ where: { id: userId }, include: { _count: { select: { accounts: true } } } })
  if (!u) throw new NotFoundError()
  if (u._count.accounts > 0) throw new BusinessError('Tài khoản đã kích hoạt. Người dùng có thể dùng “Quên mật khẩu”.')
  await sendActivation(userId, actor)
}

export async function unionOrganizations() {
  return db.unionOrganization.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, code: true, name: true } })
}
