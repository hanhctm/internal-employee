import { z } from 'zod'
import { dateKey, optionalText, uuid } from './index'

const decisionFields = {
  decisionNo: z.string().trim().min(1, 'Nhập số quyết định.').max(100),
  decisionDate: dateKey,
  awardLevel: optionalText(200),
  amount: z.number().int('Tiền thưởng là số nguyên (đồng).').min(0).max(1e12).nullable().optional(),
  decisionFileId: uuid.nullable().optional(),
  note: optionalText(1000),
}

export const awardDecisionSchema = z.object({
  awardTypeId: uuid,
  periodYear: z.number().int().min(2000, 'Năm không hợp lệ.').max(2100, 'Năm không hợp lệ.'),
  periodHalf: z.union([z.literal(1), z.literal(2)]).nullable().optional(),
  ...decisionFields,
  employeeIds: z.array(uuid).min(1, 'Chọn ít nhất một nhân viên.').max(2000),
})
export type AwardDecisionInput = z.infer<typeof awardDecisionSchema>

export const awardUpdateSchema = z.object({ id: uuid, ...decisionFields })
export type AwardUpdateInput = z.infer<typeof awardUpdateSchema>

export const resolveCodesSchema = z.object({ text: z.string().max(100_000) })
export const awardImportSchema = z.object({ fileId: uuid })
export const eligibilitySchema = z.object({ awardTypeId: uuid, year: z.number().int().min(2000).max(2100) })
