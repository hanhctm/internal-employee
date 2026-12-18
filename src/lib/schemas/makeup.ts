import { z } from 'zod'
import { dateKey, optionalText, uuid } from './index'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ không hợp lệ (HH:mm).')

export const MAKEUP_EXTRA_KIND = { ABSENT: 'Ngày vắng', EARLY_LEAVE: 'Về sớm' } as const

export const makeupSchema = z.object({
  id: uuid.optional(),
  lateIds: z.array(uuid).max(31),
  extras: z
    .array(
      z.object({
        date: dateKey,
        kind: z.enum(['ABSENT', 'EARLY_LEAVE']),
        minutes: z.coerce.number().int('Số phút là số nguyên.').min(1, 'Từ 1 đến 600 phút.').max(600, 'Từ 1 đến 600 phút.'),
      }),
    )
    .max(31),
  sessions: z.array(z.object({ date: dateKey, start: hhmm, end: hhmm })).min(1, 'Thêm ít nhất một buổi làm bù.').max(20, 'Tối đa 20 buổi.'),
  workDescription: z.string().trim().min(10, 'Nội dung công việc tối thiểu 10 ký tự.').max(2000, 'Tối đa 2.000 ký tự.'),
  planFileId: z.string({ error: 'Đính kèm file kế hoạch.' }).uuid('Đính kèm file kế hoạch.'),
})
export type MakeupInput = z.infer<typeof makeupSchema>

export const makeupDecisionSchema = z
  .object({ id: uuid, decision: z.enum(['APPROVE', 'NEEDS_INFO', 'REJECT']), note: optionalText(1000) })
  .refine((v) => v.decision === 'APPROVE' || !!v.note, { path: ['note'], message: 'Nhập ghi chú.' })
export type MakeupDecisionInput = z.infer<typeof makeupDecisionSchema>

export const shortfallSchema = z
  .object({ id: uuid, decision: z.enum(['COMPLETED', 'FAILED']), note: optionalText(1000) })
  .refine((v) => v.decision === 'COMPLETED' || !!v.note, { path: ['note'], message: 'Nhập ghi chú khi không xác nhận.' })
export type ShortfallInput = z.infer<typeof shortfallSchema>
