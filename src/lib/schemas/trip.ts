import { z } from 'zod'
import { dateKey, optionalText, uuid } from './index'

export const passportSchema = z
  .object({
    id: uuid.optional(),
    employeeId: uuid,
    number: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^$|^[A-Z0-9]{6,12}$/, 'Số hộ chiếu gồm 6–12 chữ hoặc số.')
      .optional()
      .default(''),
    type: z.enum(['ORDINARY', 'OFFICIAL', 'DIPLOMATIC']),
    issuedOn: dateKey,
    expiresOn: dateKey,
    heldByOrg: z.boolean().default(false),
  })
  .refine((v) => v.expiresOn > v.issuedOn, { path: ['expiresOn'], message: 'Ngày hết hạn phải sau ngày cấp.' })
  .refine((v) => !!v.id || v.number.length > 0, { path: ['number'], message: 'Nhập số hộ chiếu.' })
export type PassportInput = z.infer<typeof passportSchema>

export const tripMemberSchema = z.object({ employeeId: uuid, isLeader: z.boolean().default(false) })

export const tripSchema = z
  .object({
    id: uuid.optional(),
    decisionNo: z.string().trim().min(1, 'Nhập số quyết định.').max(100),
    decisionDate: dateKey,
    decisionFileId: uuid.nullable().optional(),
    purpose: z.string().trim().min(3, 'Nhập mục đích chuyến đi.').max(1000),
    hostOrganization: optionalText(300),
    cities: optionalText(300),
    countries: z.array(z.string().length(2)).min(1, 'Chọn ít nhất một quốc gia.').max(20),
    departOn: dateKey,
    returnOn: dateKey,
    fundingSource: optionalText(300),
    estimatedCost: z.number().int().min(0).max(1e13).nullable().optional(),
    members: z.array(tripMemberSchema).min(1, 'Thêm ít nhất một người đi.').max(200),
  })
  .refine((v) => v.returnOn >= v.departOn, { path: ['returnOn'], message: 'Ngày về phải từ ngày đi trở đi.' })
  .refine((v) => v.members.filter((m) => m.isLeader).length === 1, { path: ['members'], message: 'Chọn đúng một trưởng đoàn.' })
  .refine((v) => new Set(v.members.map((m) => m.employeeId)).size === v.members.length, { path: ['members'], message: 'Có người bị thêm hai lần.' })
export type TripInput = z.infer<typeof tripSchema>

export const memberCheckSchema = z.object({ tripId: uuid.optional(), employeeIds: z.array(uuid).min(1).max(200), departOn: dateKey, returnOn: dateKey })

export const cancelTripSchema = z.object({ id: uuid, reason: z.string().trim().min(5, 'Nhập lý do hủy (tối thiểu 5 ký tự).').max(1000) })
export const actualReturnSchema = z.object({ id: uuid, actualReturnOn: dateKey })
export const tripReportSchema = z.object({ tripId: uuid, fileId: uuid, summary: optionalText(1000) })
