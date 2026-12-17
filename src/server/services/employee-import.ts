import ExcelJS from 'exceljs'
import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, NotFoundError, assertRole, type Actor } from '@/server/actor'
import { hmac } from '@/server/crypto'
import * as storage from '@/server/storage'
import { saveUpload } from '@/server/services/files'
import { createUser } from '@/server/services/accounts'
import { applyIdentity } from '@/server/services/identity'
import { fieldErrorsOf } from '@/lib/schemas'
import { employeeSchema, identityUpsertSchema } from '@/lib/schemas/employees'
import { PROVINCES } from '@/lib/provinces'
import { DEPENDENT_RELATIONS } from '@/lib/constants'
import { dbDate } from '@/lib/time'

/** Cột của sheet “Nhân viên” (thứ tự = file mẫu). */
export const IMPORT_COLUMNS = [
  { key: 'code', header: 'Mã NV', required: true, width: 12 },
  { key: 'fullName', header: 'Họ tên', required: true, width: 26 },
  { key: 'dob', header: 'Ngày sinh (dd/mm/yyyy)', required: true, width: 14, date: true },
  { key: 'gender', header: 'Giới tính (Nam/Nữ)', required: true, width: 10 },
  { key: 'unitCode', header: 'Mã đơn vị', required: true, width: 12 },
  { key: 'position', header: 'Chức vụ', required: true, width: 24 },
  { key: 'hireDate', header: 'Ngày vào làm', required: true, width: 14, date: true },
  { key: 'phone', header: 'SĐT di động', required: true, width: 13 },
  { key: 'emailWork', header: 'Email công ty', required: true, width: 26 },
  { key: 'attendanceCode', header: 'Mã chấm công', width: 12 },
  { key: 'emailPersonal', header: 'Email cá nhân', width: 24 },
  { key: 'socialInsuranceNo', header: 'Mã số BHXH', width: 13 },
  { key: 'healthFacility', header: 'Nơi KCB ban đầu', width: 24 },
  { key: 'cccd', header: 'Số CCCD', width: 15 },
  { key: 'cccdIssueDate', header: 'Ngày cấp CCCD', width: 14, date: true },
  { key: 'cccdIssuePlace', header: 'Nơi cấp CCCD', width: 26 },
  { key: 'cccdExpiryDate', header: 'Ngày hết hạn CCCD', width: 14, date: true },
  { key: 'permanentAddressLine', header: 'Thường trú: số nhà, đường', width: 26 },
  { key: 'permanentWard', header: 'Thường trú: phường/xã', width: 20 },
  { key: 'permanentProvince', header: 'Thường trú: tỉnh/thành', width: 22 },
] as const
type Key = (typeof IMPORT_COLUMNS)[number]['key']
const IDENTITY_KEYS: Key[] = ['cccd', 'cccdIssueDate', 'cccdIssuePlace', 'cccdExpiryDate', 'permanentAddressLine', 'permanentWard', 'permanentProvince']
const MAX_ROWS = 2000
const SHEET = 'Nhân viên'

/** File mẫu: sheet dữ liệu + hướng dẫn + danh mục (App Flow 6). */
export async function buildEmployeeTemplate(): Promise<Buffer> {
  const units = await db.orgUnit.findMany({ where: { isActive: true }, orderBy: [{ path: 'asc' }], select: { code: true, name: true } })
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Internal Employee'
  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: c.header + ('required' in c && c.required ? ' *' : ''), key: c.key, width: c.width, style: 'date' in c ? { numFmt: 'dd/mm/yyyy' } : { numFmt: '@' } }))
  ws.getRow(1).font = { bold: true }
  ws.getRow(1).alignment = { wrapText: true, vertical: 'middle' }
  ws.getRow(1).height = 32
  ws.addRow({
    code: 'NV0001',
    fullName: 'Nguyễn Văn A',
    dob: '15/03/1995',
    gender: 'Nam',
    unitCode: units[1]?.code ?? units[0]?.code ?? 'DV',
    position: 'Chuyên viên',
    hireDate: '01/07/2020',
    phone: '0912345678',
    emailWork: 'nguyenvana@donvi.vn',
    cccd: '079095001234',
    cccdIssueDate: '10/05/2021',
    cccdIssuePlace: 'Cục Cảnh sát QLHC về TTXH',
    permanentAddressLine: '12 Lê Lợi',
    permanentWard: 'Phường Sài Gòn',
    permanentProvince: 'Thành phố Hồ Chí Minh',
  })
  ws.getRow(2).font = { italic: true, color: { argb: 'FF6B7280' } }
  for (let r = 2; r <= 1001; r++) {
    ws.getCell(r, 4).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Nam,Nữ"'] }
    ws.getCell(r, 5).dataValidation = { type: 'list', allowBlank: true, formulae: [`'Danh mục'!$A$2:$A$${units.length + 1}`] }
    ws.getCell(r, 20).dataValidation = { type: 'list', allowBlank: true, formulae: [`'Danh mục'!$D$2:$D$${PROVINCES.length + 1}`] }
  }
  const guide = wb.addWorksheet('Hướng dẫn')
  guide.columns = [{ width: 110 }]
  ;[
    'HƯỚNG DẪN NHẬP HỒ SƠ NHÂN VIÊN',
    '',
    '1. Nhập mỗi nhân viên trên 1 dòng của sheet “Nhân viên”, bắt đầu từ dòng 2. Xóa dòng ví dụ (chữ nghiêng) trước khi nhập.',
    '2. Cột có dấu * là bắt buộc. Ngày ghi theo dạng dd/mm/yyyy (vd. 05/09/1990).',
    '3. Giới tính: Nam hoặc Nữ. Mã đơn vị: lấy ở sheet “Danh mục”.',
    '4. SĐT di động gồm 10 chữ số, bắt đầu bằng 0. Mã số BHXH gồm 10 chữ số.',
    '5. CCCD: nếu nhập thì cần đủ Số CCCD (12 chữ số), Ngày cấp, Nơi cấp và địa chỉ thường trú. Số CCCD không được trùng với nhân viên khác.',
    '6. Tỉnh/thành theo danh mục 34 tỉnh/thành sau sắp xếp (sheet “Danh mục”). Phường/xã ghi theo tên mới.',
    '7. Chế độ “Tạo mới”: dòng có Mã NV đã tồn tại sẽ báo lỗi. Chế độ “Cập nhật nếu trùng mã NV”: dòng trùng mã sẽ cập nhật hồ sơ; ô để trống được giữ nguyên giá trị cũ.',
    '8. Sau khi nhập, tải file lỗi (nếu có), sửa đúng các dòng được báo rồi nhập lại file đó.',
    '',
    `Tối đa ${MAX_ROWS} dòng mỗi lần nhập. Dung lượng tối đa 10 MB.`,
  ].forEach((t, i) => {
    const row = guide.addRow([t])
    if (i === 0) row.font = { bold: true, size: 13 }
  })
  const cat = wb.addWorksheet('Danh mục')
  cat.columns = [
    { header: 'Mã đơn vị', width: 14 },
    { header: 'Tên đơn vị', width: 40 },
    { header: '', width: 4 },
    { header: 'Tỉnh/thành', width: 30 },
    { header: '', width: 4 },
    { header: 'Quan hệ thân nhân', width: 20 },
  ]
  cat.getRow(1).font = { bold: true }
  const n = Math.max(units.length, PROVINCES.length, DEPENDENT_RELATIONS.length)
  for (let i = 0; i < n; i++) cat.addRow([units[i]?.code ?? null, units[i]?.name ?? null, null, PROVINCES[i] ?? null, null, DEPENDENT_RELATIONS[i] ?? null])
  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ───────────── Đọc + kiểm tra ─────────────

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'object') {
    if ('text' in v && typeof v.text === 'string') return v.text
    if ('richText' in v) return v.richText.map((r) => r.text).join('')
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue)
    if ('hyperlink' in v) return String((v as { hyperlink: string }).hyperlink).replace(/^mailto:/, '')
  }
  return String(v).trim()
}

/** Ngày từ ô Excel: Date (UTC 00:00) hoặc chuỗi dd/mm/yyyy, d/m/yyyy, yyyy-mm-dd. */
export function parseDateCell(v: ExcelJS.CellValue): string | null | 'invalid' {
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return 'invalid'
    return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`
  }
  const s = cellText(v)
  if (!s) return null
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  let y: number, mo: number, d: number
  if (m) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  else return 'invalid'
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1900 || y > 2100) return 'invalid'
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const LABEL: Record<string, string> = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.header.replace(/ \(.*\)$/, '')]))
LABEL.orgUnitId = 'Mã đơn vị'

export type ImportRow = {
  row: number
  code: string
  fullName: string
  action: 'create' | 'update' | 'error'
  errors: string[]
  raw: string[]
}

type Parsed = {
  row: number
  raw: string[]
  values: Record<Key, string | null>
  errors: string[]
  employee?: ReturnType<typeof employeeSchema.parse>
  identity?: Record<string, string | null> | null
  existingId?: string | null
}

async function readSheet(buf: Buffer) {
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer)
  } catch {
    throw new BusinessError('Không đọc được file. Vui lòng dùng file .xlsx tải từ hệ thống.')
  }
  const ws = wb.getWorksheet(SHEET) ?? wb.worksheets[0]
  if (!ws) throw new BusinessError('File không có sheet dữ liệu.')
  const header = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map((v) => cellText(v).replace(/\s*\*$/, ''))
  const missing = IMPORT_COLUMNS.filter((c, i) => header[i] !== c.header)
  if (missing.length) throw new BusinessError(`File không đúng mẫu (cột “${missing[0]!.header}”). Vui lòng tải file mẫu mới nhất.`)
  const out: { row: number; cells: ExcelJS.CellValue[] }[] = []
  ws.eachRow({ includeEmpty: false }, (r, n) => {
    if (n === 1) return
    const cells = IMPORT_COLUMNS.map((_, i) => r.getCell(i + 1).value)
    if (cells.every((c) => cellText(c) === '')) return
    out.push({ row: n, cells })
  })
  if (out.length > MAX_ROWS) throw new BusinessError(`File có ${out.length} dòng, vượt quá ${MAX_ROWS} dòng mỗi lần nhập.`)
  return out
}

async function parseAndValidate(buf: Buffer, mode: 'create' | 'upsert'): Promise<Parsed[]> {
  const sheet = await readSheet(buf)
  const [units, emps, idents] = await Promise.all([
    db.orgUnit.findMany({ where: { isActive: true }, select: { id: true, code: true } }),
    db.employee.findMany({ select: { id: true, code: true, emailWork: true, attendanceCode: true, identity: { select: { employeeId: true } } } }),
    db.employeeIdentity.findMany({ select: { employeeId: true, cccdHash: true } }),
  ])
  const unitByCode = new Map(units.map((u) => [u.code.toUpperCase(), u.id]))
  const empByCode = new Map(emps.map((e) => [e.code.toUpperCase(), e]))
  const empByEmail = new Map(emps.map((e) => [e.emailWork.toLowerCase(), e.id]))
  const empByAtt = new Map(emps.filter((e) => e.attendanceCode).map((e) => [e.attendanceCode!, e.id]))
  const hashOwner = new Map(idents.map((i) => [Buffer.from(i.cccdHash).toString('hex'), i.employeeId]))
  const seen = { code: new Map<string, number>(), email: new Map<string, number>(), att: new Map<string, number>(), cccd: new Map<string, number>() }

  return sheet.map(({ row, cells }) => {
    const values = {} as Record<Key, string | null>
    const errors: string[] = []
    IMPORT_COLUMNS.forEach((c, i) => {
      const v = cells[i] ?? null
      if ('date' in c) {
        const d = parseDateCell(v)
        if (d === 'invalid') errors.push(`${LABEL[c.key]}: ngày không hợp lệ (dd/mm/yyyy)`)
        values[c.key] = d === 'invalid' ? null : d
      } else values[c.key] = cellText(v) || null
    })
    const raw = cells.map((c) => (c instanceof Date ? parseDateCell(c) : cellText(c)) ?? '').map((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : (s ?? '')))
    const code = (values.code ?? '').trim()
    const existing = code ? empByCode.get(code.toUpperCase()) : undefined
    const parsed: Parsed = { row, raw, values, errors, existingId: existing?.id ?? null }

    if (existing && mode === 'create') errors.push(`Mã NV ${code} đã tồn tại (chọn “Cập nhật nếu trùng mã NV” để cập nhật)`)
    // Trùng trong file
    const dupIn = (m: Map<string, number>, k: string | null | undefined, label: string) => {
      if (!k) return
      const prev = m.get(k)
      if (prev) errors.push(`${label} trùng với dòng ${prev}`)
      else m.set(k, row)
    }
    dupIn(seen.code, code.toUpperCase() || null, 'Mã NV')
    dupIn(seen.email, values.emailWork?.toLowerCase(), 'Email công ty')
    dupIn(seen.att, values.attendanceCode, 'Mã chấm công')

    const genderRaw = (values.gender ?? '').toLowerCase()
    const gender = genderRaw === 'nam' ? 'MALE' : genderRaw === 'nữ' || genderRaw === 'nu' ? 'FEMALE' : null
    if (values.gender && !gender) errors.push('Giới tính: ghi Nam hoặc Nữ')
    const unitId = values.unitCode ? unitByCode.get(values.unitCode.toUpperCase()) : undefined
    if (values.unitCode && !unitId) errors.push(`Mã đơn vị “${values.unitCode}” không có trong danh mục`)

    const r = employeeSchema.safeParse({
      code,
      attendanceCode: values.attendanceCode ?? '',
      fullName: values.fullName ?? '',
      dob: values.dob ?? '',
      gender: gender ?? '',
      orgUnitId: unitId ?? (values.unitCode ? '00000000-0000-0000-0000-000000000000' : ''),
      position: values.position ?? '',
      phone: values.phone ?? '',
      phoneSecondary: '',
      emailWork: values.emailWork ?? '',
      emailPersonal: values.emailPersonal ?? '',
      hireDate: values.hireDate ?? '',
      socialInsuranceNo: values.socialInsuranceNo ?? '',
      healthFacility: values.healthFacility ?? '',
    })
    if (!r.success) {
      const fe = fieldErrorsOf(r.error)
      for (const [k, msg] of Object.entries(fe)) {
        if (k === 'gender' && values.gender) continue
        if (k === 'orgUnitId' && values.unitCode) continue
        if ((k === 'dob' || k === 'hireDate') && errors.some((e) => e.startsWith(LABEL[k]!))) continue
        const empty = ['code', 'fullName', 'dob', 'gender', 'orgUnitId', 'position', 'hireDate', 'phone', 'emailWork'].includes(k) && !values[(k === 'orgUnitId' ? 'unitCode' : k) as Key]
        errors.push(empty ? `${LABEL[k] ?? k}: bắt buộc` : `${LABEL[k] ?? k}: ${msg}`)
      }
    } else {
      parsed.employee = r.data
      const otherEmail = empByEmail.get(r.data.emailWork)
      if (otherEmail && otherEmail !== existing?.id) errors.push('Email công ty đã được dùng cho nhân viên khác')
      const otherAtt = r.data.attendanceCode ? empByAtt.get(r.data.attendanceCode) : undefined
      if (otherAtt && otherAtt !== existing?.id) errors.push('Mã chấm công đã được dùng cho nhân viên khác')
    }

    // CCCD + thường trú: nhập thì phải đủ (trừ khi cập nhật hồ sơ đã có CCCD)
    const anyIdentity = IDENTITY_KEYS.some((k) => values[k])
    if (anyIdentity) {
      const hasExisting = !!existing?.identity
      const needAll = !hasExisting
      const ir = identityUpsertSchema.safeParse({
        cccd: values.cccd ?? '',
        cccdIssueDate: values.cccdIssueDate ?? '',
        cccdIssuePlace: values.cccdIssuePlace ?? '',
        cccdExpiryDate: values.cccdExpiryDate ?? '',
        permanentAddressLine: values.permanentAddressLine ?? '',
        permanentWard: values.permanentWard ?? '',
        permanentProvince: values.permanentProvince ?? '',
      })
      const idErrors: string[] = []
      if (!ir.success) {
        const fe = fieldErrorsOf(ir.error)
        for (const [k, msg] of Object.entries(fe)) {
          if (!needAll && !values[k as Key]) continue // cập nhật: ô trống giữ nguyên
          if ((k === 'cccdIssueDate' || k === 'cccdExpiryDate') && errors.some((e) => e.startsWith(LABEL[k]!))) continue
          idErrors.push(!values[k as Key] ? `${LABEL[k] ?? k}: bắt buộc khi nhập CCCD` : `${LABEL[k] ?? k}: ${msg}`)
        }
      }
      if (needAll && !values.cccd) idErrors.unshift('Số CCCD: bắt buộc khi nhập thông tin CCCD/thường trú')
      if (values.cccd && /^\d{12}$/.test(values.cccd.replace(/\s/g, ''))) {
        const c = values.cccd.replace(/\s/g, '')
        const owner = hashOwner.get(Buffer.from(hmac(c)).toString('hex'))
        if (owner && owner !== existing?.id) idErrors.push('Số CCCD đã được khai báo cho một hồ sơ khác')
        dupIn(seen.cccd, c, 'Số CCCD')
      }
      errors.push(...idErrors)
      if (!idErrors.length) {
        const pick: Record<string, string | null> = {}
        for (const k of IDENTITY_KEYS) if (values[k]) pick[k] = k === 'cccd' ? values[k]!.replace(/\s/g, '') : values[k]
        parsed.identity = pick
      }
    }
    return parsed
  })
}

async function loadImportFile(actor: Actor, fileId: string) {
  assertRole(actor, 'HR')
  const f = await db.file.findUnique({ where: { id: fileId } })
  if (!f || f.category !== 'import' || f.uploadedBy !== actor.userId) throw new NotFoundError('Không tìm thấy file đã tải lên.')
  if (!f.mimeType.includes('spreadsheet')) throw new BusinessError('Nhập hồ sơ chỉ nhận file .xlsx theo mẫu.')
  return storage.getBuffer(f.storageKey)
}

function summarize(rows: Parsed[]): ImportRow[] {
  return rows.map((p) => ({
    row: p.row,
    code: p.values.code ?? '',
    fullName: p.values.fullName ?? '',
    action: p.errors.length ? 'error' : p.existingId ? 'update' : 'create',
    errors: p.errors,
    raw: p.raw,
  }))
}

/** Bước 2: xem trước — không ghi gì. */
export async function previewEmployeeImport(actor: Actor, fileId: string, mode: 'create' | 'upsert') {
  const buf = await loadImportFile(actor, fileId)
  const rows = summarize(await parseAndValidate(buf, mode))
  return {
    rows,
    total: rows.length,
    valid: rows.filter((r) => r.action !== 'error').length,
    creates: rows.filter((r) => r.action === 'create').length,
    updates: rows.filter((r) => r.action === 'update').length,
    errors: rows.filter((r) => r.action === 'error').length,
  }
}

/** Bước 3: nhập các dòng hợp lệ (kiểm tra lại ở server), tạo tài khoản cho nhân viên mới, trả file lỗi. */
export async function importEmployees(actor: Actor, input: { fileId: string; mode: 'create' | 'upsert'; sendActivation: boolean }) {
  const buf = await loadImportFile(actor, input.fileId)
  const parsed = await parseAndValidate(buf, input.mode)
  let created = 0
  let updated = 0
  let accounts = 0
  const failed: Parsed[] = []
  for (const p of parsed) {
    if (p.errors.length || !p.employee) {
      failed.push(p)
      continue
    }
    const e = p.employee
    try {
      const id = await db.$transaction(async (tx) => {
        const data = {
          code: e.code,
          fullName: e.fullName,
          dob: dbDate(e.dob),
          gender: e.gender,
          orgUnitId: e.orgUnitId,
          position: e.position,
          phone: e.phone,
          emailWork: e.emailWork,
          hireDate: dbDate(e.hireDate),
          ...(e.attendanceCode ? { attendanceCode: e.attendanceCode } : {}),
          ...(e.emailPersonal ? { emailPersonal: e.emailPersonal } : {}),
          ...(e.socialInsuranceNo ? { socialInsuranceNo: e.socialInsuranceNo } : {}),
          ...(e.healthFacility ? { healthFacility: e.healthFacility } : {}),
        }
        const empId = p.existingId
          ? (await tx.employee.update({ where: { id: p.existingId }, data, select: { id: true } })).id
          : (await tx.employee.create({ data, select: { id: true } })).id
        if (p.identity) await applyIdentity(tx, empId, p.identity as never)
        await audit(actor, p.existingId ? 'employee.import_update' : 'employee.create', { type: 'employee', id: empId }, { after: { code: e.code, fullName: e.fullName, source: 'import', ...(p.identity ? { cccd: true } : {}) }, tx })
        return empId
      })
      if (p.existingId) updated++
      else {
        created++
        if (!(await db.user.count({ where: { OR: [{ email: e.emailWork }, { employeeId: id }] } }))) {
          await createUser(actor, { employeeId: id, email: e.emailWork, name: e.fullName, roles: [] }, { sendMail: input.sendActivation })
          accounts++
        }
      }
    } catch (err) {
      p.errors.push(err instanceof BusinessError ? err.message : 'Không ghi được dòng này (lỗi hệ thống)')
      failed.push(p)
    }
  }
  let errorFileId: string | null = null
  if (failed.length) errorFileId = await buildErrorFile(actor, failed)
  await audit(actor, 'employee.import', { type: 'import', id: input.fileId }, { after: { mode: input.mode, total: parsed.length, created, updated, failed: failed.length, accounts, sendActivation: input.sendActivation } })
  return { total: parsed.length, created, updated, accounts, failed: failed.length, errorFileId, errors: summarize(failed) }
}

/** File lỗi = các dòng lỗi giữ nguyên giá trị + cột “Lỗi”, sửa rồi nhập lại được. */
async function buildErrorFile(actor: Actor, rows: Parsed[]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = [
    ...IMPORT_COLUMNS.map((c) => ({ header: c.header + ('required' in c && c.required ? ' *' : ''), width: c.width, style: { numFmt: '@' } })),
    { header: 'Lỗi', width: 60 },
    { header: 'Dòng gốc', width: 10 },
  ]
  ws.getRow(1).font = { bold: true }
  for (const p of rows) {
    const r = ws.addRow([...p.raw, p.errors.join('; '), p.row])
    r.getCell(IMPORT_COLUMNS.length + 1).font = { color: { argb: 'FFB91C1C' } }
  }
  const buf = Buffer.from(await wb.xlsx.writeBuffer())
  const saved = await saveUpload(actor, { category: 'import', name: `loi-nhap-ho-so.xlsx`, data: buf, ownerEmployeeId: null })
  return saved.id
}
