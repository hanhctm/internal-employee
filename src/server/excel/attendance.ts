import { Readable } from 'node:stream'
import ExcelJS from 'exceljs'
import { z } from 'zod'
import { instantAt, type DateKey } from '@/lib/time'

/**
 * Đọc file chấm công (xlsx/csv) theo cấu hình ánh xạ cột (attendance_mappings.config).
 * Giờ trong file là giờ treo tường Việt Nam → chuẩn hóa thành thời điểm (Asia/Ho_Chi_Minh).
 * Một ô giờ có thể chứa nhiều lần chấm (vd. "07:31 12:02 16:35").
 */

const colRe = /^[A-Za-z]{1,3}$/
export const mappingConfigSchema = z.object({
  sheet: z.number().int().min(1).max(50).default(1),
  headerRow: z.number().int().min(0).max(50).default(1),
  codeCol: z.string().trim().regex(colRe, 'Cột phải là chữ cái, vd. A'),
  dateCol: z.string().trim().regex(colRe, 'Cột phải là chữ cái, vd. B'),
  timeCol: z.string().trim().regex(colRe, 'Cột phải là chữ cái, vd. C').or(z.literal('')).default(''),
  dateFormat: z.enum(['dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd']).default('dd/MM/yyyy'),
  /** Ngày và giờ nằm chung một cột (dateCol) */
  combined: z.boolean().default(false),
})
export type MappingConfig = z.infer<typeof mappingConfigSchema>

export const DEFAULT_MAPPING: MappingConfig = { sheet: 1, headerRow: 1, codeCol: 'A', dateCol: 'B', timeCol: 'C', dateFormat: 'dd/MM/yyyy', combined: false }

export type PunchRow = { row: number; code: string; date: DateKey; minutes: number; seconds: number; punchedAt: Date }
export type RowError = { row: number; code: string; message: string }

export function colIndex(letters: string): number {
  let n = 0
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const pad = (n: number) => String(n).padStart(2, '0')
function validKey(y: number, m: number, d: number): DateKey | null {
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (y < 2000 || y > 2100 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

/** Ngày dạng chữ theo định dạng đã chọn; chấp nhận / . - làm dấu phân cách. */
export function parseDateText(s: string, format: MappingConfig['dateFormat']): DateKey | null {
  const t = s.trim()
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t)
  if (m) return validKey(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t)
  if (!m) return null
  const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  return format === 'MM/dd/yyyy' ? validKey(y, a, b) : validKey(y, b, a)
}

/** Mọi mốc giờ HH:mm[:ss] trong chuỗi → [phút trong ngày, giây]. */
export function parseTimesText(s: string): [number, number][] | null {
  const out: [number, number][] = []
  const re = /(\d{1,2}):(\d{2})(?::(\d{2}))?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const h = Number(m[1])
    const mi = Number(m[2])
    const sec = m[3] ? Number(m[3]) : 0
    if (h > 23 || mi > 59 || sec > 59) return null
    out.push([h * 60 + mi, sec])
  }
  return out.length ? out : null
}

type Cell = ExcelJS.CellValue | string | number | null | undefined

function cellText(v: Cell): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('richText' in v) return v.richText.map((r) => r.text).join('')
    if ('result' in v) return cellText((v as { result: Cell }).result)
    if ('text' in v) return String((v as { text: string }).text)
  }
  return String(v).trim()
}

/** Ô ngày: Date (ExcelJS trả giờ treo tường ở UTC), số serial Excel hoặc chữ. */
function cellDate(v: Cell, format: MappingConfig['dateFormat']): DateKey | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : validKey(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate())
  if (typeof v === 'number' && v > 30000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400) * 1000)
    return validKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  if (typeof v === 'object' && v !== null && 'result' in v) return cellDate((v as { result: Cell }).result, format)
  return parseDateText(cellText(v), format)
}

/** Ô giờ: Date (1899-12-30 HH:mm), số (phần thập phân của ngày) hoặc chữ (có thể nhiều giờ). */
function cellTimes(v: Cell): [number, number][] | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null
    return [[v.getUTCHours() * 60 + v.getUTCMinutes(), v.getUTCSeconds()]]
  }
  if (typeof v === 'number') {
    const frac = v - Math.floor(v)
    const total = Math.round(frac * 86400)
    return [[Math.floor(total / 60) % 1440, total % 60]]
  }
  if (typeof v === 'object' && v !== null && 'result' in v) return cellTimes((v as { result: Cell }).result)
  return parseTimesText(cellText(v))
}

function rowPunches(values: Cell[], rowNo: number, cfg: MappingConfig): { punches: PunchRow[]; error?: RowError } {
  const code = cellText(values[colIndex(cfg.codeCol)]).replace(/\.0$/, '')
  const dateCell = values[colIndex(cfg.dateCol)]
  const timeCell = cfg.combined ? dateCell : values[colIndex(cfg.timeCol || 'C')]
  const blank = (c: Cell) => cellText(c) === '' && !(c instanceof Date) && typeof c !== 'number'
  if (!code && blank(dateCell) && blank(timeCell)) return { punches: [] }
  if (!code) return { punches: [], error: { row: rowNo, code, message: 'Thiếu mã chấm công' } }
  const date = cellDate(dateCell, cfg.dateFormat)
  if (!date) return { punches: [], error: { row: rowNo, code, message: `Ngày không hợp lệ (định dạng ${cfg.dateFormat})` } }
  let times: [number, number][] | null
  if (cfg.combined && !(dateCell instanceof Date) && typeof dateCell !== 'number') {
    const s = cellText(dateCell)
    times = parseTimesText(s.replace(/^\S+\s*/, ''))
  } else times = cellTimes(timeCell)
  if (!times) return { punches: [], error: { row: rowNo, code, message: 'Giờ chấm công không hợp lệ (HH:mm hoặc HH:mm:ss)' } }
  return {
    punches: times.map(([minutes, seconds]) => ({
      row: rowNo,
      code,
      date,
      minutes,
      seconds,
      punchedAt: new Date(instantAt(date, minutes).getTime() + seconds * 1000),
    })),
  }
}

function detectDelimiter(line: string): string {
  const counts = [',', ';', '\t'].map((d) => [d, line.split(d).length] as const)
  return counts.sort((a, b) => b[1] - a[1])[0]![0]
}

function parseCsvLine(line: string, delim: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === delim) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

/** Duyệt từng dòng dữ liệu (bỏ qua dòng tiêu đề) — xlsx đọc dạng stream. */
async function* readRows(buf: Buffer, kind: 'xlsx' | 'csv', cfg: MappingConfig): AsyncGenerator<{ row: number; values: Cell[] }> {
  if (kind === 'csv') {
    const text = buf.toString('utf8').replace(/^\uFEFF/, '')
    const lines = text.split(/\r?\n/)
    const delim = detectDelimiter(lines[cfg.headerRow > 0 ? cfg.headerRow - 1 : 0] ?? '')
    for (let i = cfg.headerRow; i < lines.length; i++) {
      const line = lines[i]!
      if (!line.trim()) continue
      yield { row: i + 1, values: parseCsvLine(line, delim) }
    }
    return
  }
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(buf), { sharedStrings: 'cache', styles: 'cache', worksheets: 'emit', hyperlinks: 'ignore', entries: 'emit' })
  let sheetNo = 0
  for await (const ws of reader) {
    sheetNo++
    if (sheetNo !== cfg.sheet) continue
    for await (const row of ws) {
      if (row.number <= cfg.headerRow) continue
      // row.values là mảng 1-based
      const vals = (row.values as Cell[]).slice(1)
      yield { row: row.number, values: vals }
    }
    break
  }
}

export type ParsedAttendance = {
  rows: number
  punches: PunchRow[]
  errors: RowError[]
  dateFrom: DateKey | null
  dateTo: DateKey | null
  /** Dòng đầu (cho bước xem trước) */
  head: { row: number; code: string; date: DateKey; time: string }[]
}

export async function parseAttendanceFile(buf: Buffer, kind: 'xlsx' | 'csv', cfg: MappingConfig, opts: { headRows?: number; maxErrors?: number } = {}): Promise<ParsedAttendance> {
  const res: ParsedAttendance = { rows: 0, punches: [], errors: [], dateFrom: null, dateTo: null, head: [] }
  const headRows = opts.headRows ?? 20
  for await (const { row, values } of readRows(buf, kind, cfg)) {
    const r = rowPunches(values, row, cfg)
    if (!r.punches.length && !r.error) continue
    res.rows++
    if (r.error) {
      if (res.errors.length < (opts.maxErrors ?? 1000)) res.errors.push(r.error)
      continue
    }
    for (const p of r.punches) {
      res.punches.push(p)
      if (!res.dateFrom || p.date < res.dateFrom) res.dateFrom = p.date
      if (!res.dateTo || p.date > res.dateTo) res.dateTo = p.date
      if (res.head.length < headRows) res.head.push({ row: p.row, code: p.code, date: p.date, time: `${pad(Math.floor(p.minutes / 60))}:${pad(p.minutes % 60)}${p.seconds ? ':' + pad(p.seconds) : ''}` })
    }
  }
  return res
}
