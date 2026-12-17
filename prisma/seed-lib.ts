import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { db } from '../src/server/db'

/** Tạo tài khoản đăng nhập bằng email + mật khẩu (bảng users + accounts theo better-auth). */
export async function createLogin(opts: {
  email: string
  name: string
  password: string
  employeeId?: string | null
  roles?: ('HR' | 'LEADER' | 'ADMIN')[]
  mustChangePassword?: boolean
}): Promise<string> {
  const found = await db.user.findUnique({ where: { email: opts.email } })
  if (found) return found.id
  const id = randomUUID()
  await db.user.create({
    data: {
      id,
      email: opts.email,
      name: opts.name,
      emailVerified: true,
      employeeId: opts.employeeId ?? null,
      mustChangePassword: opts.mustChangePassword ?? true,
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: 'credential', password: await hashPassword(opts.password) },
      },
      roles: { create: (opts.roles ?? []).map((role) => ({ role })) },
    },
  })
  return id
}

