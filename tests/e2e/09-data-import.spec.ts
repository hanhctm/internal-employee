import { expect, test, type Page } from '@playwright/test'
import ExcelJS from 'exceljs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { OUT, asUser, employeeIdOf, sql } from './helpers'

/**
 * PRD 8.2 bước 1 (chuyển đổi dữ liệu) + App Flow 6 (Nghỉ có phép: nhập Excel):
 * tải file mẫu từ hệ thống → điền → tải lên → xem trước lỗi theo dòng → nhập dòng hợp lệ → file lỗi.
 */
async function fillTemplate(page: Page, template: string, name: string, rows: (string | null)[][]) {
  const res = await page.request.get(`/api/templates/${template}`)
  expect(res.status()).toBe(200)
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load((await res.body()) as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]!
  ws.spliceRows(2, 1) // bỏ dòng ví dụ
  rows.forEach((r, i) => r.forEach((v, j) => (ws.getCell(i + 2, j + 1).value = v)))
  await fs.mkdir(OUT, { recursive: true })
  const file = path.join(OUT, name)
  await wb.xlsx.writeFile(file)
  return file
}

test('HR nhập thành viên đoàn thể từ Excel', async ({ browser }) => {
  const u = await asUser(browser, 'hr@donvi.vn')
  const { page } = u
  await page.goto('/unions')
  await page.getByRole('link', { name: 'Nhập từ Excel' }).click()
  await expect(page).toHaveURL(/\/unions\/import$/)
  const file = await fillTemplate(page, 'unions.xlsx', 'doan-the.xlsx', [
    ['NV0027', 'DOAN', '01/03/2015', 'Chi đoàn 1', null, null, null, null, null],
    ['NV0027', 'HOIPN', '01/03/2015', null, null, null, null, null, null],
  ])
  await page.setInputFiles('#union-imp-file', file)
  await expect(page.getByText('1 sẽ nhập')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Dòng 3: Hội Phụ nữ chỉ gồm nhân viên nữ')).toBeVisible()
  await page.getByRole('button', { name: 'Nhập 1 dòng hợp lệ' }).click()
  await expect(page.getByText('Đã nhập 1/2 dòng')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('link', { name: 'Tải file lỗi để sửa' })).toBeVisible()
  const nv21 = await employeeIdOf('nv21@donvi.vn')
  const rows = await sql<{ cell_name: string }>(`SELECT m.cell_name FROM memberships m JOIN union_organizations o ON o.id = m.organization_id WHERE m.employee_id = $1 AND o.code = 'DOAN' AND m.status = 'ACTIVE'`, [nv21])
  expect(rows.map((r) => r.cell_name)).toEqual(['Chi đoàn 1'])
  expect(u.errors).toEqual([])
  await u.context.close()
})

test('HR nhập nghỉ có phép từ Excel', async ({ browser }) => {
  const u = await asUser(browser, 'hr@donvi.vn')
  const { page } = u
  await page.goto('/attendance/leaves')
  await page.getByRole('link', { name: 'Nhập từ Excel' }).click()
  await expect(page).toHaveURL(/\/attendance\/leaves\/import$/)
  const file = await fillTemplate(page, 'leaves.xlsx', 'nghi-phep.xlsx', [
    ['NV0023', '04/01/2027', '06/01/2027', 'Cả ngày', 'Phép năm', 'Nhập từ sổ phép'],
    ['NV0023', '08/01/2027', null, 'Chiều', 'Việc riêng có lương', null],
  ])
  await page.setInputFiles('#leave-imp-file', file)
  await expect(page.getByText('2 sẽ nhập')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' }).click()
  await expect(page.getByText('Nhập thành công')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('link', { name: 'Về Nghỉ có phép' }).click()
  await page.goto('/attendance/leaves?month=2027-01')
  await expect(page.getByRole('cell', { name: /NV0023/ })).toHaveCount(2)
  expect(u.errors).toEqual([])
  await u.context.close()
})
