import ExcelJS from 'exceljs'

export type Column<T> = { header: string; width?: number; value: (row: T, index: number) => string | number | Date | null | undefined; date?: boolean }

/** Bảng Excel có định dạng (Tech Stack 5): header in đậm, độ rộng cột, freeze pane. */
export async function sheetBuffer<T>(opts: { sheet: string; title?: string; columns: Column<T>[]; rows: T[] }): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Internal Employee'
  const ws = wb.addWorksheet(opts.sheet.slice(0, 31))
  let start = 1
  if (opts.title) {
    ws.addRow([opts.title]).font = { bold: true, size: 13 }
    ws.addRow([])
    start = 3
  }
  const header = ws.addRow(opts.columns.map((c) => c.header))
  header.font = { bold: true }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF5' } }
  opts.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1)
    col.width = c.width ?? 16
    if (c.date) col.numFmt = 'dd/mm/yyyy'
  })
  opts.rows.forEach((r, i) => ws.addRow(opts.columns.map((c) => c.value(r, i) ?? null)))
  ws.views = [{ state: 'frozen', ySplit: start }]
  ws.autoFilter = { from: { row: start, column: 1 }, to: { row: start, column: opts.columns.length } }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

export function xlsxResponse(buf: Buffer, fileName: string) {
  return new Response(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${fileName.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'cache-control': 'no-store',
    },
  })
}
