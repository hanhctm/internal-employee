import { randomUUID } from 'node:crypto'
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { loadActor, hasRole, hasPermission, type Actor, type Permission, type Role } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'

export const MAX_FAILED_LOGINS = 5
export const LOCK_MINUTES = 15
export const SESSION_HOURS = 8

const ssoEnabled = Boolean(process.env.MS_ENTRA_CLIENT_ID && process.env.MS_ENTRA_CLIENT_SECRET)

function ipOf(h: Headers | undefined | null): string | null {
  const raw = h?.get('x-forwarded-for')?.split(',')[0]?.trim() || h?.get('x-real-ip') || null
  return raw && /^[0-9a-fA-F:.]+$/.test(raw) ? raw : null
}

export const auth = betterAuth({
  appName: 'Internal Employee',
  baseURL: process.env.BETTER_AUTH_URL || process.env.APP_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [process.env.APP_URL, process.env.BETTER_AUTH_URL].filter((x): x is string => Boolean(x)),
  database: prismaAdapter(db, { provider: 'postgresql' }),
  advanced: {
    database: { generateId: () => randomUUID() },
    ipAddress: { ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'] },
  },
  session: { expiresIn: 60 * 60 * SESSION_HOURS, updateAge: 60 * 60 * SESSION_HOURS },
  user: {
    additionalFields: {
      employeeId: { type: 'string', required: false, input: false },
      isActive: { type: 'boolean', required: false, input: false, defaultValue: true },
      mustChangePassword: { type: 'boolean', required: false, input: false, defaultValue: true },
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token }) => {
      await enqueueEmail({
        template: 'password-reset',
        to: user.email,
        data: { ho_ten: user.name, link: appUrl(`/reset-password/${token}`), han: '30 phút kể từ khi gửi' },
        dedupeKey: `password-reset:${token}`,
      })
    },
  },
  socialProviders: ssoEnabled
    ? {
        microsoft: {
          clientId: process.env.MS_ENTRA_CLIENT_ID!,
          clientSecret: process.env.MS_ENTRA_CLIENT_SECRET!,
          tenantId: process.env.MS_ENTRA_TENANT_ID || 'common',
          // Chỉ khớp email đã tồn tại, không tự tạo tài khoản mới
          disableSignUp: true,
          disableImplicitSignUp: true,
        },
      }
    : undefined,
  account: { accountLinking: { enabled: true, trustedProviders: ['microsoft'] } },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 120,
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/request-password-reset': { window: 60, max: 3 },
      '/reset-password': { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Tài khoản đã khóa (nghỉ việc) không tạo được phiên, kể cả qua SSO
        before: async (session) => {
          const u = await db.user.findUnique({ where: { id: session.userId }, select: { isActive: true } })
          if (!u?.isActive) return false
          return { data: session }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/sign-in/email') return
      const email = String((ctx.body as { email?: string } | undefined)?.email ?? '').trim().toLowerCase()
      const u = await db.user.findUnique({ where: { email }, select: { isActive: true, lockedUntil: true } })
      if (!u) return
      if (!u.isActive) throw new APIError('FORBIDDEN', { message: 'Tài khoản đã ngừng hoạt động. Liên hệ phòng Nhân sự.', code: 'ACCOUNT_INACTIVE' })
      if (u.lockedUntil && u.lockedUntil > new Date())
        throw new APIError('FORBIDDEN', { message: 'Tài khoản tạm khóa 15 phút do đăng nhập sai nhiều lần.', code: 'ACCOUNT_LOCKED' })
    }),
    after: createAuthMiddleware(async (ctx) => {
      const ip = ipOf(ctx.request?.headers ?? ctx.headers)
      if (ctx.path === '/sign-in/email') {
        const email = String((ctx.body as { email?: string } | undefined)?.email ?? '').trim().toLowerCase()
        const session = ctx.context.newSession
        if (session) {
          await db.user.update({ where: { id: session.user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } })
          await audit({ userId: session.user.id }, 'auth.login', { type: 'user', id: session.user.id }, { ip })
          return
        }
        const returned = ctx.context.returned
        const code = returned instanceof APIError ? (returned.body as { code?: string } | undefined)?.code : undefined
        if (code === 'ACCOUNT_LOCKED' || code === 'ACCOUNT_INACTIVE') return
        const u = await db.user.findUnique({ where: { email }, select: { id: true, failedLoginCount: true } })
        if (!u) return
        const count = u.failedLoginCount + 1
        const lock = count >= MAX_FAILED_LOGINS
        await db.user.update({
          where: { id: u.id },
          data: lock ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } : { failedLoginCount: count },
        })
        await audit({ userId: u.id }, lock ? 'auth.locked' : 'auth.login_failed', { type: 'user', id: u.id }, { ip, after: { failedLoginCount: count } })
        if (lock) throw new APIError('FORBIDDEN', { message: 'Tài khoản tạm khóa 15 phút do đăng nhập sai nhiều lần.', code: 'ACCOUNT_LOCKED' })
      }
      if (ctx.path === '/sign-out') {
        const s = ctx.context.session
        if (s) await audit({ userId: s.user.id }, 'auth.logout', { type: 'user', id: s.user.id }, { ip })
      }
    }),
  },
  plugins: [nextCookies()],
})

export const isSsoEnabled = () => ssoEnabled

// ───────────── Actor ─────────────

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }))

/** Actor của request hiện tại (cache theo request). null nếu chưa đăng nhập hoặc tài khoản bị khóa. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const s = await getSession()
  if (!s) return null
  return loadActor(s.user.id)
})

export async function requestIp(): Promise<string | null> {
  return ipOf(await headers())
}

/** Chỉ nhận đường dẫn nội bộ cho callbackUrl (chống open redirect). */
export function safeCallbackUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\') || /[\r\n]/.test(url)) return null
  return url
}

type Guard = { roles?: Role[]; permissions?: Permission[]; allowMustChange?: boolean; check?: (a: Actor) => boolean }

/** Dùng ở đầu mỗi trang trong (app): chưa đăng nhập → /login, phải đổi mật khẩu → /account?force=1, thiếu quyền → /403. */
export async function requirePageActor(guard: Guard = {}): Promise<Actor> {
  const actor = await getActor()
  const h = await headers()
  if (!actor) {
    const path = safeCallbackUrl(h.get('x-pathname'))
    redirect(path && path !== '/' ? `/login?callbackUrl=${encodeURIComponent(path)}` : '/login')
  }
  if (actor.mustChangePassword && !guard.allowMustChange) redirect('/account?force=1')
  if (guard.roles && !hasRole(actor, ...guard.roles)) redirect('/403')
  if (guard.permissions && !guard.permissions.every((p) => hasPermission(actor, p))) redirect('/403')
  if (guard.check && !guard.check(actor)) redirect('/403')
  return actor
}

/** Cho Route Handler: trả Actor hoặc Response 401/403. */
export async function requireApiActor(guard: Omit<Guard, 'allowMustChange'> = {}): Promise<Actor | Response> {
  const actor = await getActor()
  if (!actor) return Response.json({ error: 'Chưa đăng nhập' }, { status: 401 })
  if (guard.roles && !hasRole(actor, ...guard.roles)) return Response.json({ error: 'Không có quyền' }, { status: 403 })
  if (guard.permissions && !guard.permissions.every((p) => hasPermission(actor, p))) return Response.json({ error: 'Không có quyền' }, { status: 403 })
  if (guard.check && !guard.check(actor)) return Response.json({ error: 'Không có quyền' }, { status: 403 })
  return actor
}
