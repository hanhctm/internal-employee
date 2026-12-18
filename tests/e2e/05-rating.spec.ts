import { expect, test } from '@playwright/test'
import { asUser, mobile, sql, todayVN, waitMail } from './helpers'

/**
 * Tech Stack 10.2 — luồng 5: kỳ xếp loại tháng trước đang mở (worker mở tự động ngày 1) →
 * quản lý áp gợi ý, sửa 1 người sang C có lý do → nộp → HR chốt → nhân viên thấy kết quả.
 */
test('xếp loại: áp gợi ý → sửa C có lý do → nộp → HR chốt → nhân viên xem', async ({ browser }) => {
  const t = todayVN()
  const [y, m] = t.ym.split('-').map(Number) as [number, number]
  const ym = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const monthVN = `${ym.slice(5)}/${ym.slice(0, 4)}`
  const [period] = await sql<{ status: string }>(`SELECT status::text AS status FROM rating_periods WHERE to_char(month,'YYYY-MM') = $1`, [ym])
  expect(period?.status, `kỳ ${ym} đang mở`).toBe('OPEN')
  const [target] = await sql<{ name: string }>(`SELECT e.full_name AS name FROM users u JOIN employees e ON e.id = u.employee_id WHERE u.email = 'nv16@donvi.vn'`)
  const name = target!.name

  // 1. Quản lý
  const mg = await asUser(browser, 'manager2@donvi.vn')
  await mg.page.goto(`/ratings/${ym}`)
  await mg.page.getByRole('button', { name: 'Áp gợi ý cho các dòng chưa xếp' }).click()
  await expect(mg.page.locator('[data-sonner-toast]').first()).toBeVisible()
  const group = mg.page.getByRole('radiogroup', { name: `Xếp loại ${name}` })
  await group.getByRole('radio', { name: 'C' }).click()
  await expect(mg.page.getByText('Loại C bắt buộc ghi nhận xét.').first()).toBeVisible()
  await expect(mg.page.getByRole('button', { name: /^Nộp xếp loại/ })).toBeDisabled()
  await mg.page.getByLabel(`Nhận xét cho ${name}`).fill('Nhiều lần chậm tiến độ công việc được giao trong tháng.')
  // Các dòng còn thiếu nhận xét (gợi ý C) → ghi lý do
  const missing = mg.page.locator('input[aria-invalid=true]')
  for (let i = await missing.count(); i > 0; i--) await missing.first().fill('Theo gợi ý: vi phạm giờ giấc trong tháng.')
  await expect(mg.page.getByText('Đã lưu').first()).toBeVisible()
  await mg.page.getByRole('button', { name: /^Nộp xếp loại/ }).click()
  await mg.page.getByRole('dialog').getByRole('button', { name: 'Nộp xếp loại' }).click()
  await expect(mg.page.getByText(/Đã nộp xếp loại/).first()).toBeVisible()

  // 2. HR chốt (các bộ phận khác chưa nộp → chốt có lý do)
  const hr = await asUser(browser, 'hr@donvi.vn')
  await hr.page.goto(`/ratings/${ym}`)
  const closeBtn = hr.page.getByRole('button', { name: 'Chốt kỳ', exact: true })
  if (await closeBtn.isEnabled()) {
    await closeBtn.click()
    await hr.page.getByRole('dialog').getByRole('button', { name: 'Chốt kỳ' }).click()
  } else {
    await hr.page.getByRole('button', { name: 'Chốt dù còn thiếu' }).click()
    await hr.page.fill('#period-note', 'Quá hạn nộp; chốt theo gợi ý cho bộ phận chưa nộp.')
    await hr.page.getByRole('dialog').getByRole('button', { name: 'Chốt dù còn thiếu' }).click()
  }
  await expect(hr.page.getByText(/Kỳ đã chốt ngày/)).toBeVisible()

  // 3. Nhân viên
  const emp = await asUser(browser, 'nv16@donvi.vn', mobile)
  await emp.page.goto('/me/profile?tab=ratings')
  const item = emp.page.locator('main li', { hasText: monthVN })
  await expect(item).toContainText('C')
  await expect(item).toContainText('Nhiều lần chậm tiến độ')
  expect(await waitMail('to:nv16@donvi.vn', new RegExp(`Kết quả xếp loại tháng ${monthVN}`))).toHaveLength(1)
  expect([...mg.errors, ...hr.errors, ...emp.errors]).toEqual([])
  await Promise.all([mg.context.close(), hr.context.close(), emp.context.close()])
})
