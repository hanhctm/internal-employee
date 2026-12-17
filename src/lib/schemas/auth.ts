import { z } from './index'

export const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự.')
  .max(128, 'Mật khẩu tối đa 128 ký tự.')
  .regex(/[A-Za-zÀ-ỹ]/, 'Mật khẩu phải có cả chữ và số.')
  .regex(/\d/, 'Mật khẩu phải có cả chữ và số.')

const confirm = <T extends { password: string; confirm: string }>(v: T) => v.password === v.confirm

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
  callbackUrl: z.string().optional(),
})

export const forgotPasswordSchema = z.object({ email: z.string().trim().toLowerCase().email('Email không hợp lệ.') })

export const setPasswordSchema = z
  .object({ token: z.string().min(10), password: passwordSchema, confirm: z.string() })
  .refine(confirm, { message: 'Mật khẩu nhập lại không khớp.', path: ['confirm'] })

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'), password: passwordSchema, confirm: z.string() })
  .refine(confirm, { message: 'Mật khẩu nhập lại không khớp.', path: ['confirm'] })
  .refine((v) => v.password !== v.currentPassword, { message: 'Mật khẩu mới phải khác mật khẩu hiện tại.', path: ['password'] })

export const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.'),
  employeeId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, 'Vui lòng nhập họ tên.').max(120),
  roles: z.array(z.enum(['HR', 'LEADER', 'ADMIN'])).default([]),
})
export type CreateUserInput = z.infer<typeof createUserSchema>

export const grantPermissionSchema = z.object({
  userId: z.string().min(1),
  permission: z.enum(['PII_VIEW', 'PARTY_VIEW', 'UNION_OFFICER']),
  organizationId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(5, 'Vui lòng ghi lý do cấp quyền (ít nhất 5 ký tự).').max(500),
})
