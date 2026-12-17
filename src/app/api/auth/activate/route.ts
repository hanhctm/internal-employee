import { APIError } from 'better-auth/api'
import { auth } from '@/server/auth'
import { fieldErrorsOf } from '@/lib/schemas'
import { setPasswordSchema } from '@/lib/schemas/auth'
import { activateAccount } from '@/server/services/accounts'
import { BusinessError } from '@/server/actor'
import { logError } from '@/server/log'

/** POST /api/auth/activate { token, password, confirm } → đặt mật khẩu lần đầu, tự đăng nhập (set cookie phiên). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = setPasswordSchema.safeParse(body)
  if (!parsed.success) return Response.json({ error: 'Dữ liệu không hợp lệ.', fieldErrors: fieldErrorsOf(parsed.error) }, { status: 400 })
  let email: string
  try {
    email = await activateAccount(parsed.data.token, parsed.data.password)
  } catch (e) {
    if (e instanceof BusinessError) return Response.json({ error: e.message }, { status: 410 })
    logError('app/api/auth/activate/route', e)
    return Response.json({ error: 'Đã có lỗi xảy ra. Vui lòng thử lại.' }, { status: 500 })
  }
  try {
    const res = await auth.api.signInEmail({ body: { email, password: parsed.data.password }, headers: request.headers, asResponse: true })
    const out = Response.json({ ok: true, redirect: '/welcome' })
    for (const c of res.headers.getSetCookie()) out.headers.append('set-cookie', c)
    return out
  } catch (e) {
    if (!(e instanceof APIError)) logError('app/api/auth/activate/route', e)
    return Response.json({ ok: true, redirect: '/login' })
  }
}
