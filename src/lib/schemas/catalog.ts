import { z } from 'zod'

const code = (re: RegExp, msg: string) => z.string().trim().toUpperCase().regex(re, msg)
const name = z.string().trim().min(2, 'Tên tối thiểu 2 ký tự.').max(120, 'Tên tối đa 120 ký tự.')
const sortOrder = z.coerce.number().int().min(0).max(999).default(0)
const optInt = (min: number, max: number) => z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().min(min).max(max).nullable())

export const unionOrgSchema = z.object({
  id: z.string().uuid().optional(),
  code: code(/^[A-Z][A-Z0-9_]{1,19}$/, 'Mã gồm chữ in hoa, số, dấu gạch dưới (2–20 ký tự).'),
  name,
  isParty: z.boolean().default(false),
  genderRestriction: z.enum(['MALE', 'FEMALE']).nullable().default(null),
  maxAgeYears: optInt(16, 70),
  sortOrder,
  isActive: z.boolean().default(true),
})

export const eligibilityRuleSchema = z.object({
  window: z.enum(['HALF_YEAR_1', 'YEAR']),
  requireAllMonthsRated: z.boolean().default(true),
  maxCountC: optInt(0, 12),
  minCountA: optInt(0, 12),
})

export const awardTypeSchema = z
  .object({
    id: z.string().uuid().optional(),
    code: code(/^[A-Z][A-Z0-9_]{1,29}$/, 'Mã gồm chữ in hoa, số, dấu gạch dưới (2–30 ký tự).'),
    name,
    cycle: z.enum(['YEAR', 'HALF_YEAR', 'ADHOC']),
    target: z.enum(['INDIVIDUAL', 'FAMILY']).default('INDIVIDUAL'),
    requiresAwardTypeId: z.string().uuid().nullable().default(null),
    eligibilityRule: eligibilityRuleSchema.nullable().default(null),
    sortOrder,
    isActive: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.eligibilityRule?.window === 'HALF_YEAR_1' && v.cycle !== 'HALF_YEAR')
      ctx.addIssue({ code: 'custom', path: ['eligibilityRule', 'window'], message: 'Cửa sổ 6 tháng đầu năm chỉ dùng cho danh hiệu theo 6 tháng.' })
    if (v.eligibilityRule && v.cycle === 'ADHOC') ctx.addIssue({ code: 'custom', path: ['eligibilityRule', 'window'], message: 'Danh hiệu theo đợt không có gợi ý tự động.' })
    if (v.id && v.requiresAwardTypeId === v.id) ctx.addIssue({ code: 'custom', path: ['requiresAwardTypeId'], message: 'Không thể yêu cầu chính danh hiệu này.' })
  })

export const lateReasonSchema = z.object({
  code: code(/^[A-Z][A-Z0-9_]{1,29}$/, 'Mã gồm chữ in hoa, số, dấu gạch dưới (2–30 ký tự).'),
  name,
  requiresActualTime: z.boolean().default(false),
  sortOrder,
  isActive: z.boolean().default(true),
  isNew: z.boolean().default(false),
})

export const countrySchema = z.object({
  code: code(/^[A-Z]{2}$/, 'Mã quốc gia ISO gồm 2 chữ cái.'),
  nameVi: name,
  isActive: z.boolean().default(true),
  isNew: z.boolean().default(false),
})

export const catalogKinds = ['unions', 'awards', 'reasons', 'countries'] as const
export type CatalogKind = (typeof catalogKinds)[number]
export const deleteCatalogSchema = z.object({ kind: z.enum(catalogKinds), id: z.string().min(1) })

export type UnionOrgInput = z.infer<typeof unionOrgSchema>
export type AwardTypeInput = z.infer<typeof awardTypeSchema>
export type LateReasonInput = z.infer<typeof lateReasonSchema>
export type CountryInput = z.infer<typeof countrySchema>
