import { z } from 'zod'
import { optionalText, uuid } from './index'

const month = z.string().regex(/^\d{4}-\d{2}$/, 'Tháng không hợp lệ.')

export const setRatingSchema = z.object({ id: uuid, grade: z.enum(['A', 'B', 'C']), comment: optionalText(1000) })
export type SetRatingInput = z.infer<typeof setRatingSchema>

export const periodMonthSchema = z.object({ month })

export const closePeriodSchema = z.object({ month, force: z.boolean().default(false), note: optionalText(1000) }).refine((v) => !v.force || !!v.note, { path: ['note'], message: 'Nhập lý do chốt khi còn bộ phận chưa nộp.' })

export const reopenPeriodSchema = z.object({ month, reason: z.string().trim().min(5, 'Nhập lý do mở lại (tối thiểu 5 ký tự).').max(1000) })

export const reassignRaterSchema = z.object({ month, ids: z.array(uuid).min(1).max(500), raterEmployeeId: uuid })
