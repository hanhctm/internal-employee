import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { DEFAULT_MAPPING, colIndex, parseAttendanceFile, parseDateText, parseTimesText } from './attendance'

async function xlsx(rows: unknown[][], opts: { dateFmt?: string; timeFmt?: string } = {}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Data')
  ws.addRow(['Mã CC', 'Ngày', 'Giờ'])
  for (const r of rows) ws.addRow(r)
  if (opts.dateFmt) ws.getColumn(2).numFmt = opts.dateFmt
  if (opts.timeFmt) ws.getColumn(3).numFmt = opts.timeFmt
  return Buffer.from(await wb.xlsx.writeBuffer())
}

describe('attendance file parsing', () => {
  it('helpers', () => {
    expect(colIndex('A')).toBe(0)
    expect(colIndex('AA')).toBe(26)
    expect(parseDateText('07/12/2026', 'dd/MM/yyyy')).toBe('2026-12-07')
    expect(parseDateText('12/07/2026', 'MM/dd/yyyy')).toBe('2026-12-07')
    expect(parseDateText('2026-12-07', 'dd/MM/yyyy')).toBe('2026-12-07')
    expect(parseDateText('31/02/2026', 'dd/MM/yyyy')).toBeNull()
    expect(parseTimesText('07:35:59')).toEqual([[455, 59]])
    expect(parseTimesText('07:31 12:02 16:35')).toHaveLength(3)
    expect(parseTimesText('25:00')).toBeNull()
  })

  it('xlsx with text cells, multi-time cell and errors; VN wall clock → UTC instant', async () => {
    const buf = await xlsx([
      ['1001', '07/12/2026', '07:35:59'],
      ['1001', '07/12/2026', '07:31 16:35'],
      ['', '07/12/2026', '07:30'],
      ['1002', '31/13/2026', '07:30'],
      ['1002', '08/12/2026', 'abc'],
      [null, null, null],
    ])
    const r = await parseAttendanceFile(buf, 'xlsx', DEFAULT_MAPPING)
    expect(r.rows).toBe(5)
    expect(r.punches).toHaveLength(3)
    expect(r.punches[0]!.punchedAt.toISOString()).toBe('2026-12-07T00:35:59.000Z')
    expect(r.errors.map((e) => e.row)).toEqual([4, 5, 6])
    expect(r.dateFrom).toBe('2026-12-07')
  })

  it('xlsx with real date/time cells', async () => {
    const buf = await xlsx(
      [
        [1001, new Date(Date.UTC(2026, 11, 7)), new Date(Date.UTC(1899, 11, 30, 7, 36, 0))],
        [1001, new Date(Date.UTC(2026, 11, 7)), 0.6875],
      ],
      { dateFmt: 'dd/mm/yyyy', timeFmt: 'hh:mm' },
    )
    const r = await parseAttendanceFile(buf, 'xlsx', DEFAULT_MAPPING)
    expect(r.errors).toEqual([])
    expect(r.punches.map((p) => p.punchedAt.toISOString())).toEqual(['2026-12-07T00:36:00.000Z', '2026-12-07T09:30:00.000Z'])
  })

  it('csv combined date-time column with ; delimiter and BOM', async () => {
    const csv = '\uFEFFMã;Thời điểm\n1001;07/12/2026 07:40\n"1002";2026-12-07 23:50:10\n'
    const r = await parseAttendanceFile(Buffer.from(csv), 'csv', { ...DEFAULT_MAPPING, codeCol: 'A', dateCol: 'B', combined: true })
    expect(r.errors).toEqual([])
    expect(r.punches.map((p) => [p.code, p.punchedAt.toISOString()])).toEqual([
      ['1001', '2026-12-07T00:40:00.000Z'],
      ['1002', '2026-12-07T16:50:10.000Z'],
    ])
  })
})
