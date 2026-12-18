import { expect, test } from '@playwright/test'
import path from 'node:path'
import { asUser, employeeIdOf, FIXTURES, mobile, waitMail } from './helpers'

/** Tech Stack 10.2 — luồng 6: nhân viên sửa CCCD → HR duyệt → lịch sử thay đổi ghi nhận. */
test('đề nghị đổi CCCD → HR duyệt → lịch sử', async ({ browser }) => {
  const newCccd = '079099333444'
  const emp = await asUser(browser, 'nv04@donvi.vn', mobile)
  await emp.page.goto('/me/profile?tab=identity')
  await emp.page.getByRole('button', { name: /Đề nghị thay đổi/ }).first().click()
  await emp.page.fill('#r-cccd', '12345')
  await emp.page.fill('#r-issue', '2025-09-01')
  await emp.page.fill('#r-place', 'Cục Cảnh sát QLHC về TTXH')
  await emp.page.fill('#r-exp', '2045-06-25')
  await emp.page.getByRole('button', { name: 'Gửi duyệt' }).click()
  await expect(emp.page.getByText(/12 chữ số/).first()).toBeVisible()
  await emp.page.fill('#r-cccd', newCccd)
  await emp.page.setInputFiles('#r-front', path.join(FIXTURES, 'cccd-mat-truoc.png'))
  await expect(emp.page.getByText('cccd-mat-truoc.png')).toBeVisible()
  await emp.page.getByRole('button', { name: 'Gửi duyệt' }).click()
  await expect(emp.page.getByText('Đang chờ phòng Nhân sự duyệt')).toBeVisible()
  // Số mới không xuất hiện đầy đủ trong URL / toast
  expect(emp.page.url()).not.toContain(newCccd)

  const hr = await asUser(browser, 'hr@donvi.vn')
  await hr.page.goto('/profile-requests')
  const nameCell = hr.page.locator('tbody tr').filter({ hasText: 'CCCD' }).first()
  await nameCell.getByRole('link').first().click()
  await expect(hr.page.getByRole('dialog').getByText('Số CCCD')).toBeVisible()
  await hr.page.getByRole('dialog').getByRole('button', { name: 'Duyệt', exact: true }).click()
  await expect(hr.page.getByText('Không có đề nghị nào chờ duyệt')).toBeVisible()

  const id = await employeeIdOf('nv04@donvi.vn')
  await hr.page.goto(`/employees/${id}?tab=history`)
  await expect(hr.page.locator('tbody tr').first()).toContainText(/CCCD/)
  await expect(hr.page.locator('tbody')).not.toContainText(newCccd) // lịch sử chỉ hiện số đã che
  await hr.page.goto(`/employees/${id}?tab=identity`)
  await expect(hr.page.locator('dd .font-mono').first()).toContainText('3444')
  await expect(hr.page.locator('dd .font-mono').first()).not.toContainText(newCccd)

  expect(await waitMail('to:nv04@donvi.vn', /Kết quả đề nghị thay đổi/)).toHaveLength(1)
  expect([...emp.errors, ...hr.errors]).toEqual([])
  await Promise.all([emp.context.close(), hr.context.close()])
})
