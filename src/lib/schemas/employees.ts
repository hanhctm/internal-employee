import { z, dateKey, optionalText, uuid } from '@/lib/schemas'
import { DEPENDENT_RELATIONS } from '@/lib/constants'
import { PROVINCES } from '@/lib/provinces'

/** FR-1.4: SDT di động Việt Nam 10 số; CCCD đúng 12 chữ số. */
export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, ''))
  .pipe(z.string().regex(/^0\d{9}$/, 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0.'))
export const optionalPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, ''))
  .pipe(z.union([z.literal(''), z.string().regex(/^0\d{9}$/, 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0.')]))
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()
export const cccd = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{12}$/, 'CCCD phải có 12 chữ số.'))
const optionalDate = z
  .union([z.literal(''), dateKey])
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()
const optionalEmail = z
  .union([z.literal(''), z.string().trim().toLowerCase().email('Email không hợp lệ.')])
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()
const province = z.enum(PROVINCES, { error: 'Chọn tỉnh/thành trong danh mục.' })
const required = (label: string, max = 200) => z.string().trim().min(1, `Nhập ${label}.`).max(max, `Tối đa ${max} ký tự.`)

export const contactSchema = z.object({
  phone,
  phoneSecondary: optionalPhone,
  emailPersonal: optionalEmail,
  emergencyContactName: optionalText(120),
  emergencyContactPhone: optionalPhone,
  currentAddressLine: optionalText(200),
  currentWard: optionalText(120),
  currentProvince: z
    .union([z.literal(''), province])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
})
export type ContactInput = z.infer<typeof contactSchema>

export const employeeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, 'Nhập mã nhân viên.')
      .max(20, 'Tối đa 20 ký tự.')
      .regex(/^[A-Za-z0-9._-]+$/, 'Mã nhân viên chỉ gồm chữ, số, dấu chấm, gạch.'),
    attendanceCode: optionalText(30),
    fullName: required('họ tên', 120),
    dob: dateKey,
    gender: z.enum(['MALE', 'FEMALE'], { error: 'Chọn giới tính.' }),
    orgUnitId: uuid,
    position: required('chức vụ', 120),
    phone,
    phoneSecondary: optionalPhone,
    emailWork: z.string().trim().toLowerCase().email('Email công ty không hợp lệ.'),
    emailPersonal: optionalEmail,
    emergencyContactName: optionalText(120),
    emergencyContactPhone: optionalPhone,
    hireDate: dateKey,
    socialInsuranceNo: z
      .union([z.literal(''), z.string().trim().regex(/^\d{10}$/, 'Mã số BHXH gồm 10 chữ số.')])
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    healthFacility: optionalText(200),
    avatarFileId: uuid.nullable().optional(),
  })
  .refine((v) => v.hireDate >= v.dob, { path: ['hireDate'], message: 'Ngày vào làm phải sau ngày sinh.' })
export type EmployeeInput = z.infer<typeof employeeSchema>

export const permanentAddressSchema = z.object({
  permanentAddressLine: required('số nhà, đường'),
  permanentWard: required('phường/xã', 120),
  permanentProvince: province,
})

const identityBase = z.object({
  cccdIssueDate: dateKey,
  cccdIssuePlace: required('nơi cấp'),
  cccdExpiryDate: optionalDate,
  cccdFrontFileId: uuid.nullable().optional(),
  cccdBackFileId: uuid.nullable().optional(),
})
const expiryAfterIssue = (v: { cccdIssueDate: string; cccdExpiryDate?: string | null }) => !v.cccdExpiryDate || v.cccdExpiryDate > v.cccdIssueDate

/** Nhân viên đề nghị đổi CCCD (nhóm IDENTITY). */
export const identityChangeSchema = identityBase
  .extend({ cccd })
  // Lần khai báo đầu (chưa có CCCD) phải kèm địa chỉ thường trú
  .extend(permanentAddressSchema.partial().shape)
  .refine(expiryAfterIssue, { path: ['cccdExpiryDate'], message: 'Ngày hết hạn phải sau ngày cấp.' })

/** HR ghi trực tiếp CCCD + địa chỉ. CCCD để trống = giữ số cũ (chỉ khi đã có). */
export const identityUpsertSchema = identityBase
  .extend({ cccd: z.union([z.literal(''), cccd]).optional() })
  .extend(permanentAddressSchema.shape)
  .refine(expiryAfterIssue, { path: ['cccdExpiryDate'], message: 'Ngày hết hạn phải sau ngày cấp.' })
export type IdentityUpsertInput = z.infer<typeof identityUpsertSchema>

export const dependentSchema = z
  .object({
    fullName: required('họ tên', 120),
    relation: z.enum(DEPENDENT_RELATIONS, { error: 'Chọn quan hệ.' }),
    dob: dateKey,
    gender: z
      .union([z.literal(''), z.enum(['MALE', 'FEMALE'])])
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    idNumber: z
      .union([z.literal(''), z.string().trim().regex(/^\d{9,12}$/, 'Số CCCD/định danh gồm 9–12 chữ số.')])
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    healthInsuranceNo: optionalText(20),
    insuranceScheme: optionalText(120),
    insuredFrom: optionalDate,
    insuredTo: optionalDate,
    isInsured: z.boolean().default(false),
  })
  .refine((v) => !v.insuredFrom || !v.insuredTo || v.insuredTo >= v.insuredFrom, { path: ['insuredTo'], message: 'Đến ngày phải sau từ ngày.' })
export type DependentInput = z.infer<typeof dependentSchema>

const evidence = z.array(uuid).max(5, 'Tối đa 5 file minh chứng.').default([])

/** requestProfileChange: payload theo nhóm, kèm minh chứng. */
export const profileChangeSchema = z.discriminatedUnion('group', [
  z.object({ group: z.literal('IDENTITY'), data: identityChangeSchema, evidenceFileIds: evidence.refine((v) => v.length > 0, 'Tải lên ảnh CCCD làm minh chứng.') }),
  z.object({ group: z.literal('PERMANENT_ADDRESS'), data: permanentAddressSchema, evidenceFileIds: evidence }),
  z.object({ group: z.literal('DEPENDENT_ADD'), data: dependentSchema, evidenceFileIds: evidence }),
  z.object({ group: z.literal('DEPENDENT_UPDATE'), targetId: uuid, data: dependentSchema, evidenceFileIds: evidence }),
  z.object({ group: z.literal('DEPENDENT_REMOVE'), targetId: uuid, data: z.object({ reason: required('lý do', 500) }), evidenceFileIds: evidence }),
])
export type ProfileChangeInput = z.infer<typeof profileChangeSchema>

export const reviewSchema = z
  .object({ id: uuid, decision: z.enum(['APPROVE', 'REJECT']), note: optionalText(500) })
  .refine((v) => v.decision === 'APPROVE' || !!v.note, { path: ['note'], message: 'Nhập lý do từ chối.' })

export const markLeftSchema = z.object({ employeeId: uuid, leftOn: dateKey, note: optionalText(500) })

export const membershipSchema = z
  .object({
    employeeId: uuid,
    organizationId: uuid,
    joinedOn: dateKey,
    cellName: optionalText(120),
    positionTitle: optionalText(120),
    note: optionalText(500),
    party: z
      .object({
        admittedOn: dateKey,
        officialOn: optionalDate,
        cardNo: z
          .union([z.literal(''), z.string().trim().regex(/^[0-9A-Za-z.-]{4,20}$/, 'Số thẻ Đảng viên không hợp lệ.')])
          .transform((v) => (v === '' ? null : v))
          .nullable()
          .optional(),
      })
      .refine((v) => !v.officialOn || v.officialOn >= v.admittedOn, { path: ['officialOn'], message: 'Ngày chính thức phải sau ngày vào Đảng.' })
      .nullable()
      .optional(),
  })
export type MembershipInput = z.infer<typeof membershipSchema>

export const updateMembershipSchema = membershipSchema.safeExtend({ id: uuid }).omit({ employeeId: true, organizationId: true })

export const endMembershipSchema = z.object({
  id: uuid,
  status: z.enum(['TRANSFERRED', 'GRADUATED', 'ENDED'], { error: 'Chọn lý do kết thúc.' }),
  endedOn: dateKey,
  note: optionalText(500),
})

export const bulkMembersSchema = z.object({
  organizationId: uuid,
  employeeIds: z.array(uuid).min(1, 'Chọn ít nhất 1 nhân viên.').max(500),
  joinedOn: dateKey,
  cellName: optionalText(120),
})

export const orgUnitSchema = z.object({
  id: uuid.optional(),
  code: z
    .string()
    .trim()
    .min(1, 'Nhập mã đơn vị.')
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'Mã chỉ gồm chữ, số, gạch.'),
  name: required('tên đơn vị', 160),
  parentId: uuid.nullable().optional(),
  managerEmployeeId: uuid.nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
})
export type OrgUnitInput = z.infer<typeof orgUnitSchema>
