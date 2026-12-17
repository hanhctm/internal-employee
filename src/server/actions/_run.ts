import { z } from 'zod'
import { fieldErrorsOf } from '@/lib/schemas'
import { BusinessError, ForbiddenError, NotFoundError, hasRole, type Actor, type Role } from '@/server/actor'
import { getActor } from '@/server/auth'
import { logError } from '@/server/log'

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> }

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data })
export const fail = (error: string, fieldErrors?: Record<string, string>): ActionResult<never> => ({ ok: false, error, fieldErrors })

/** Khung chung cho Server Action: getActor → validate Zod → service → trả { ok, data } | { ok:false, error }. */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  fn: (actor: Actor, data: z.infer<S>) => Promise<T>,
  opts: { roles?: Role[] } = {},
): Promise<ActionResult<T>> {
  const actor = await getActor()
  if (!actor) return fail('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
  if (opts.roles && !hasRole(actor, ...opts.roles)) return fail('Bạn không có quyền thực hiện thao tác này.')
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    const fe = fieldErrorsOf(parsed.error)
    return fail(Object.values(fe)[0] ?? 'Dữ liệu không hợp lệ.', fe)
  }
  try {
    return ok(await fn(actor, parsed.data))
  } catch (e) {
    return toFailure(e)
  }
}

export function toFailure(e: unknown): ActionResult<never> {
  if (e instanceof BusinessError) return fail(e.message, e.fieldErrors)
  if (e instanceof ForbiddenError || e instanceof NotFoundError) return fail(e.message)
  // Lỗi khóa unique / ràng buộc CSDL hiển thị gọn
  const code = (e as { code?: string })?.code
  if (code === 'P2002') return fail('Dữ liệu bị trùng với bản ghi đã có.')
  logError('server/actions/_run', e)
  return fail('Đã có lỗi xảy ra. Vui lòng thử lại.')
}
