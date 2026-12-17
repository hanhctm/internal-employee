import { z } from 'zod'

// Thông báo lỗi Zod mặc định bằng tiếng Việt (Tech Stack 6.1); schema cụ thể có thể ghi đè.
z.config(z.locales.vi())

export { z }

/** Chuyển lỗi Zod thành { field: message } (lấy lỗi đầu tiên mỗi trường). */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_'
    if (!out[key]) out[key] = issue.message
  }
  return out
}

export const uuid = z.string().uuid('Mã không hợp lệ.')
export const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ (dd/mm/yyyy).')
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional()
