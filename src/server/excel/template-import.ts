import ExcelJS from 'exceljs'
import { db } from '@/server/db'
import { BusinessError, NotFoundError, assertRole, type Actor } from '@/server/actor'
import * as storage from '@/server/storage'
import { saveUpload } from '@/server/services/files'

/** Hạ tầng chung cho các file mẫu nhập liệu (đoàn thể, nghỉ phép): đọc theo cột mẫu, file lỗi để sửa rồi nhập lại. */
export type TemplateColumn = { key: string; header: string; required?: boolean; width: number; date?: boolean; list?: string }

export function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'object') {
    if ('text' in v && typeof v.text === 'string') return v.text.trim()
    if ('richText' in v) return v.richText.map((r) => r.text).join('').trim()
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

/** Hiển thị lại giá trị ô trong file lỗi / xem trước (ngày → dd/mm/yyyy). */
export function rawText(v: ExcelJS.CellValue, date?: boolean): string {
  if (date) {
    const d = parseDateCell(v)
    if (d && d !== 'invalid') return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
  }
  return cellText(v)
}

/** File .xlsx do chính HR tải lên (category import). */
export async function loadImportFile(actor: Actor, fileId: string, what: string) {
  assertRole(actor, 'HR')
  const f = await db.file.findUnique({ where: { id: fileId } })
  if (!f || f.category !== 'import' || f.uploadedBy !== actor.userId) throw new NotFoundError('Không tìm thấy file đã tải lên.')
  if (!f.mimeType.includes('spreadsheet')) throw new BusinessError(`${what} chỉ nhận file .xlsx theo mẫu.`)
  return storage.getBuffer(f.storageKey)
}

export type SheetRow = { row: number; cells: ExcelJS.CellValue[] }

/** Đọc sheet dữ liệu; cột phải đúng tên và thứ tự file mẫu. */
export async function readTemplateSheet(buf: Buffer, sheet: string, columns: TemplateColumn[], maxRows: number): Promise<SheetRow[]> {
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer)
  } catch {
    throw new BusinessError('Không đọc được file. Vui lòng dùng file .xlsx tải từ hệ thống.')
  }
  const ws = wb.getWorksheet(sheet) ?? wb.worksheets[0]
  if (!ws) throw new BusinessError('File không có sheet dữ liệu.')
  const header = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map((v) => cellText(v).replace(/\s*\*$/, ''))
  const wrong = columns.find((c, i) => header[i] !== c.header)
  if (wrong) throw new BusinessError(`File không đúng mẫu (cột “${wrong.header}”). Vui lòng tải file mẫu mới nhất.`)
  const out: SheetRow[] = []
  ws.eachRow({ includeEmpty: false }, (r, n) => {
    if (n === 1) return
    const cells = columns.map((_, i) => r.getCell(i + 1).value)
    if (cells.every((c) => cellText(c) === '')) return
    out.push({ row: n, cells })
  })
  if (!out.length) throw new BusinessError('File chưa có dòng dữ liệu nào.')
  if (out.length > maxRows) throw new BusinessError(`File có ${out.length} dòng, vượt quá ${maxRows} dòng mỗi lần nhập.`)
  return out
}

/** File mẫu: sheet dữ liệu (1 dòng ví dụ chữ nghiêng) + Hướng dẫn + Danh mục. */
export async function buildTemplate(opts: {
  sheet: string
  columns: TemplateColumn[]
  example: Record<string, string>
  guide: string[]
  catalog: { header: string; width: number; values: string[] }[]
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Internal Employee'
  const ws = wb.addWorksheet(opts.sheet, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = opts.columns.map((c) => ({ header: c.header + (c.required ? ' *' : ''), key: c.key, width: c.width, style: c.date ? { numFmt: 'dd/mm/yyyy' } : { numFmt: '@' } }))
  ws.getRow(1).font = { bold: true }
  ws.getRow(1).alignment = { wrapText: true, vertical: 'middle' }
  ws.getRow(1).height = 32
  ws.addRow(opts.example)
  ws.getRow(2).font = { italic: true, color: { argb: 'FF6B7280' } }
  opts.columns.forEach((c, i) => {
    if (!c.list) return
    for (let r = 2; r <= 1001; r++) ws.getCell(r, i + 1).dataValidation = { type: 'list', allowBlank: true, formulae: [c.list] }
  })
  const guide = wb.addWorksheet('Hướng dẫn')
  guide.columns = [{ width: 110 }]
  opts.guide.forEach((t, i) => {
    const row = guide.addRow([t])
    if (i === 0) row.font = { bold: true, size: 13 }
  })
  if (opts.catalog.length) {
    const cat = wb.addWorksheet('Danh mục')
    cat.columns = opts.catalog.flatMap((c, i) => [...(i ? [{ header: '', width: 4 }] : []), { header: c.header, width: c.width }])
    cat.getRow(1).font = { bold: true }
    const n = Math.max(...opts.catalog.map((c) => c.values.length))
    for (let i = 0; i < n; i++) cat.addRow(opts.catalog.flatMap((c, j) => [...(j ? [null] : []), c.values[i] ?? null]))
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** File lỗi = các dòng lỗi giữ nguyên giá trị + cột “Lỗi”; sửa rồi nhập lại được (cột thừa ở cuối được bỏ qua). */
export async function buildErrorFile(actor: Actor, opts: { sheet: string; columns: TemplateColumn[]; fileName: string; rows: { row: number; raw: string[]; errors: string[] }[] }) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(opts.sheet, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = [
    ...opts.columns.map((c) => ({ header: c.header + (c.required ? ' *' : ''), width: c.width, style: { numFmt: '@' } })),
    { header: 'Lỗi', width: 60 },
    { header: 'Dòng gốc', width: 10 },
  ]
  ws.getRow(1).font = { bold: true }
  for (const p of opts.rows) {
    const r = ws.addRow([...p.raw, p.errors.join('; '), p.row])
    r.getCell(opts.columns.length + 1).font = { color: { argb: 'FFB91C1C' } }
  }
  const buf = Buffer.from(await wb.xlsx.writeBuffer())
  const saved = await saveUpload(actor, { category: 'import', name: opts.fileName, data: buf, ownerEmployeeId: null })
  return saved.id
}
