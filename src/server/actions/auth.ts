'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { APIError } from 'better-auth/api'
import { auth, getActor, safeCallbackUrl } from '@/server/auth'
import { db } from '@/server/db'
import { fieldErrorsOf } from '@/lib/schemas'
import { changePasswordSchema, forgotPasswordSchema, loginSchema, setPasswordSchema } from '@/lib/schemas/auth'
import { getEmailOptOut, markPasswordChanged, resetLoginCounters, setEmailOptOut } from '@/server/services/accounts'
import { audit } from '@/server/audit'
import { fail, ok, type ActionResult } from './_run'
import { logError } from '@/server/log'

export type FormState = { error?: string; fieldErrors?: Record<string, string>; done?: boolean; email?: string } | null

const codeOf = (e: unknown) => (e instanceof APIError ? ((e.body as { code?: string } | undefined)?.code ?? '') : '')

/** Đăng nhập lỗi → trả lại email đã nhập (React 19 reset form sau action; không trả lại mật khẩu). */
export async function loginAction(prev: FormState, form: FormData): Promise<FormState> {
  const r = await signIn(prev, form)
  return r ? { ...r, email: String(form.get('email') ?? '').slice(0, 254) } : r
}

async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) }
  const { email, password, callbackUrl } = parsed.data
  let userId: string
  try {
    const res = await auth.api.signInEmail({ body: { email, password }, headers: await headers() })
    userId = res.user.id
  } catch (e) {
    const code = codeOf(e)
    if (code === 'ACCOUNT_LOCKED') return { error: 'Tài khoản tạm khóa 15 phút do đăng nhập sai nhiều lần.' }
    if (code === 'ACCOUNT_INACTIVE') return { error: 'Tài khoản đã ngừng hoạt động. Liên hệ phòng Nhân sự.' }
    if (e instanceof APIError && e.statusCode === 429) return { error: 'Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi 1 phút.' }
    if (!(e instanceof APIError)) logError('server/actions/auth', e)
    return { error: 'Email hoặc mật khẩu không đúng.' }
  }
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { mustChangePassword: true, employee: { select: { profileReviewedAt: true, welcomeSkips: true } } },
  })
  const cb = safeCallbackUrl(callbackUrl)
  if (u?.mustChangePassword) redirect(cb ? `/account?force=1&callbackUrl=${encodeURIComponent(cb)}` : '/account?force=1')
  if (cb) redirect(cb)
  if (u?.employee && !u.employee.profileReviewedAt && u.employee.welcomeSkips < 3) redirect('/welcome')
  redirect('/dashboard')
}

export async function forgotPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), email: String(form.get('email') ?? '').slice(0, 254) }
  try {
    // Chỉ gửi cho tài khoản đang hoạt động; luôn trả cùng một thông điệp để không lộ email nào tồn tại.
    const u = await db.user.findUnique({ where: { email: parsed.data.email }, select: { isActive: true } })
    if (u?.isActive) await auth.api.requestPasswordReset({ body: { email: parsed.data.email, redirectTo: '/reset-password' }, headers: await headers() })
  } catch (e) {
    if (!(e instanceof APIError)) logError('server/actions/auth', e)
  }
  return { done: true }
}

export async function resetPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = setPasswordSchema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) }
  try {
    const v = await db.verification.findFirst({ where: { identifier: `reset-password:${parsed.data.token}` }, select: { value: true } })
    await auth.api.resetPassword({ body: { newPassword: parsed.data.password, token: parsed.data.token }, headers: await headers() })
    if (v) {
      const user = await db.user.findUnique({ where: { id: v.value }, select: { id: true, email: true } })
      if (user) {
        await resetLoginCounters(user.email)
        await audit({ userId: user.id }, 'auth.reset_password', { type: 'user', id: user.id })
      }
    }
  } catch (e) {
    if (!(e instanceof APIError)) logError('server/actions/auth', e)
    return { error: 'Liên kết đã hết hạn hoặc đã được dùng. Vui lòng yêu cầu đặt lại mật khẩu lần nữa.' }
  }
  redirect('/login?reset=1')
}

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await getActor()
  if (!actor) redirect('/login')
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) }
  try {
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.password, revokeOtherSessions: true },
      headers: await headers(),
    })
  } catch (e) {
    if (e instanceof APIError) return { fieldErrors: { currentPassword: 'Mật khẩu hiện tại không đúng.' } }
    logError('server/actions/auth', e)
    return { error: 'Đã có lỗi xảy ra. Vui lòng thử lại.' }
  }
  const wasForced = actor.mustChangePassword
  await markPasswordChanged(actor)
  if (wasForced) {
    const cb = safeCallbackUrl(String(form.get('callbackUrl') ?? ''))
    const emp = actor.employeeId && !actor.profileReviewedAt && actor.welcomeSkips < 3
    redirect(cb ?? (emp ? '/welcome' : '/dashboard'))
  }
  revalidatePath('/account')
  return { done: true }
}

export async function revokeOtherSessionsAction(): Promise<ActionResult> {
  const actor = await getActor()
  if (!actor) return fail('Phiên đăng nhập đã hết hạn.')
  await auth.api.revokeOtherSessions({ headers: await headers() })
  await audit(actor, 'auth.revoke_other_sessions', { type: 'user', id: actor.userId })
  revalidatePath('/account')
  return ok(null)
}

export async function setEmailOptOutAction(optOut: boolean): Promise<ActionResult<boolean>> {
  const actor = await getActor()
  if (!actor) return fail('Phiên đăng nhập đã hết hạn.')
  await setEmailOptOut(actor, optOut)
  return ok(await getEmailOptOut(actor))
}

export async function signOutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() })
  redirect('/login')
}
