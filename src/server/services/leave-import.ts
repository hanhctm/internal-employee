import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, type Actor } from '@/server/actor'
import { upsertLeave } from '@/server/services/attendance'
import { buildErrorFile, buildTemplate, cellText, loadImportFile, parseDateCell, rawText, readTemplateSheet, type TemplateColumn } from '@/server/excel/template-import'
import { fieldErrorsOf } from '@/lib/schemas'
import { leaveSchema, type LeaveInput } from '@/lib/schemas/attendance'
import { LEAVE_TYPES } from '@/lib/constants'
import { dateKeyOfDbDate, fmtDateKey } from '@/lib/time'

/** Nhập nghỉ có phép từ Excel (App Flow 6 — Nghỉ có phép: “Thêm lẻ hoặc nhập Excel”). */
const SHEET = 'Nghỉ có phép'
const MAX_ROWS = 2000
const MAX_DAYS = 366
const PARTS = { 'cả ngày': 'FULL', sáng: 'AM', chiều: 'PM' } as const
const PART_LABEL = { FULL: 'Cả ngày', AM: 'Sáng', PM: 'Chiều' } as const
const COLUMNS: TemplateColumn[] = [
  { key: 'code', header: 'Mã NV', required: true, width: 12 },
  { key: 'fromDate', header: 'Từ ngày (dd/mm/yyyy)', required: true, width: 15, date: true },
  { key: 'toDate', header: 'Đến ngày', width: 14, date: true },
  { key: 'part', header: 'Buổi (Cả ngày/Sáng/Chiều)', width: 16, list: '"Cả ngày,Sáng,Chiều"' },
  { key: 'leaveType', header: 'Loại nghỉ', required: true, width: 22, list: `'Danh mục'!$A$2:$A$${LEAVE_TYPES.length + 1}` },
  { key: 'note', header: 'Ghi chú', width: 30 },
]

export async function buildLeaveTemplate(): Promise<Buffer> {
  return buildTemplate({
    sheet: SHEET,
    columns: COLUMNS,
    example: { code: 'NV0001', fromDate: '05/01/2027', toDate: '07/01/2027', part: 'Cả ngày', leaveType: 'Phép năm' },
    guide: [
      'HƯỚNG DẪN NHẬP NGHỈ CÓ PHÉP',
      '',
      '1. Mỗi dòng là một khoảng nghỉ của một nhân viên. Xóa dòng ví dụ (chữ nghiêng) trước khi nhập.',
      '2. Cột có dấu * là bắt buộc. Ngày ghi dạng dd/mm/yyyy. Đến ngày để trống = nghỉ 1 ngày.',
      '3. Buổi: Cả ngày (mặc định), Sáng hoặc Chiều. Nghỉ nửa ngày chỉ áp dụng cho 1 ngày.',
      '4. Loại nghỉ lấy ở sheet “Danh mục”.',
      '5. Khoảng nghỉ không được trùng ngày nghỉ đã nhập của cùng nhân viên. Dòng giống hệt khoảng nghỉ đã có được bỏ qua, nên nhập lại cùng file không tạo trùng.',
      '6. Lượt đi trễ rơi vào ngày nghỉ sẽ tự hủy (kể cả lượt đã gửi giải trình); lượt đã được chấp nhận giữ nguyên.',
      '',
      `Tối đa ${MAX_ROWS} dòng mỗi lần nhập.`,
    ],
    catalog: [{ header: 'Loại nghỉ', width: 26, values: [...LEAVE_TYPES] }],
  })
}

export type LeaveImportRow = { row: number; code: string; fullName: string; detail: string; action: 'create' | 'skip' | 'error'; errors: string[]; raw: string[] }
type Parsed = LeaveImportRow & { input?: LeaveInput }

const overlaps = (a: { fromDate: string; toDate: string }, b: { fromDate: string; toDate: string }) => a.fromDate <= b.toDate && b.fromDate <= a.toDate
const spanDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1

async function parseRows(buf: Buffer): Promise<Parsed[]> {
  const sheet = await readTemplateSheet(buf, SHEET, COLUMNS, MAX_ROWS)
  const codes = [...new Set(sheet.map((r) => cellText(r.cells[0]).toUpperCase()).filter(Boolean))]
  const emps = await db.employee.findMany({ where: { code: { in: codes, mode: 'insensitive' } }, select: { id: true, code: true, fullName: true, status: true } })
  const empByCode = new Map(emps.map((e) => [e.code.toUpperCase(), e]))
  const existing = await db.leave.findMany({ where: { employeeId: { in: emps.map((e) => e.id) } }, select: { employeeId: true, fromDate: true, toDate: true, part: true, leaveType: true } })
  const existingBy = new Map<string, { fromDate: string; toDate: string; part: string; leaveType: string }[]>()
  for (const l of existing) {
    const list = existingBy.get(l.employeeId) ?? []
    list.push({ fromDate: dateKeyOfDbDate(l.fromDate), toDate: dateKeyOfDbDate(l.toDate), part: l.part, leaveType: l.leaveType })
    existingBy.set(l.employeeId, list)
  }
  const inFile = new Map<string, { fromDate: string; toDate: string; row: number }[]>()
  const typeByLower = new Map(LEAVE_TYPES.map((t) => [t.toLowerCase(), t]))

  return sheet.map(({ row, cells }) => {
    const v = Object.fromEntries(COLUMNS.map((c, i) => [c.key, cellText(cells[i])])) as Record<string, string>
    const raw = COLUMNS.map((c, i) => rawText(cells[i], c.date))
    const errors: string[] = []
    const emp = v.code ? empByCode.get(v.code.toUpperCase()) : undefined
    const p: Parsed = { row, code: v.code ?? '', fullName: emp?.fullName ?? '', detail: '', action: 'error', errors, raw }

    if (!v.code) errors.push('Thiếu Mã NV')
    else if (!emp) errors.push(`Không có nhân viên mã ${v.code}`)
    else if (emp.status !== 'ACTIVE') errors.push('Nhân viên đã nghỉ việc')
    const from = parseDateCell(cells[1] ?? null)
    const toRaw = parseDateCell(cells[2] ?? null)
    if (from === 'invalid') errors.push('Từ ngày: ngày không hợp lệ (dd/mm/yyyy)')
    else if (!from) errors.push('Thiếu Từ ngày')
    if (toRaw === 'invalid') errors.push('Đến ngày: ngày không hợp lệ (dd/mm/yyyy)')
    const part = v.part ? PARTS[v.part.toLowerCase() as keyof typeof PARTS] : 'FULL'
    if (!part) errors.push('Buổi phải là Cả ngày, Sáng hoặc Chiều')
    const leaveType = v.leaveType ? typeByLower.get(v.leaveType.toLowerCase()) : undefined
    if (!v.leaveType) errors.push('Thiếu Loại nghỉ')
    else if (!leaveType) errors.push(`Loại nghỉ “${v.leaveType}” không có trong danh mục`)
    if (errors.length || !emp || !from || from === 'invalid' || toRaw === 'invalid' || !part || !leaveType) return p

    const to = toRaw ?? from
    p.detail = `${fmtDateKey(from)}${to !== from ? ` – ${fmtDateKey(to)}` : ''} · ${PART_LABEL[part]} · ${leaveType}`
    const parsed = leaveSchema.safeParse({ employeeId: emp.id, fromDate: from, toDate: to, part, leaveType, note: v.note ?? '' })
    if (!parsed.success) {
      errors.push(...Object.values(fieldErrorsOf(parsed.error)))
      return p
    }
    if (spanDays(from, to) > MAX_DAYS) errors.push(`Khoảng nghỉ dài quá ${MAX_DAYS} ngày`)
    const range = { fromDate: from, toDate: to }
    const dupInFile = (inFile.get(emp.id) ?? []).find((x) => overlaps(x, range))
    if (dupInFile) errors.push(`Trùng ngày với dòng ${dupInFile.row}`)
    const hit = (existingBy.get(emp.id) ?? []).find((x) => overlaps(x, range))
    if (hit && !errors.length) {
      if (hit.fromDate === from && hit.toDate === to && hit.part === part && hit.leaveType === leaveType) {
        p.action = 'skip'
        errors.push('Đã có khoảng nghỉ này — bỏ qua')
      } else errors.push(`Trùng với ngày nghỉ đã nhập (${fmtDateKey(hit.fromDate)} – ${fmtDateKey(hit.toDate)})`)
    }
    inFile.set(emp.id, [...(inFile.get(emp.id) ?? []), { ...range, row }])
    if (errors.length) return p
    p.action = 'create'
    p.input = parsed.data
    return p
  })
}

const strip = (rows: Parsed[]): LeaveImportRow[] => rows.map(({ row, code, fullName, detail, action, errors, raw }) => ({ row, code, fullName, detail, action, errors, raw }))

export async function previewLeaveImport(actor: Actor, fileId: string) {
  const rows = await parseRows(await loadImportFile(actor, fileId, 'Nhập nghỉ có phép'))
  return {
    rows: strip(rows),
    total: rows.length,
    creates: rows.filter((r) => r.action === 'create').length,
    skips: rows.filter((r) => r.action === 'skip').length,
    errors: rows.filter((r) => r.action === 'error').length,
  }
}

export async function importLeaves(actor: Actor, fileId: string) {
  const rows = await parseRows(await loadImportFile(actor, fileId, 'Nhập nghỉ có phép'))
  let created = 0
  let cancelled = 0
  const failed: Parsed[] = []
  for (const p of rows) {
    if (p.action === 'error') failed.push(p)
    if (p.action !== 'create' || !p.input) continue
    try {
      // upsertLeave kiểm tra lại trùng, ghi audit leave.create và tính lại ngày công (hủy lượt trễ trong ngày nghỉ)
      const r = await upsertLeave(actor, p.input)
      cancelled += r.cancelled
      created++
    } catch (err) {
      p.action = 'error'
      p.errors.push(err instanceof BusinessError ? err.message : 'Không ghi được dòng này (lỗi hệ thống)')
      failed.push(p)
    }
  }
  const skipped = rows.filter((r) => r.action === 'skip').length
  const errorFileId = failed.length ? await buildErrorFile(actor, { sheet: SHEET, columns: COLUMNS, fileName: 'loi-nhap-nghi-phep.xlsx', rows: failed }) : null
  await audit(actor, 'leave.import', { type: 'import', id: fileId }, { after: { total: rows.length, created, skipped, failed: failed.length, cancelledLate: cancelled } })
  return { total: rows.length, created, skipped, failed: failed.length, cancelled, errorFileId, errors: strip(failed) }
}
