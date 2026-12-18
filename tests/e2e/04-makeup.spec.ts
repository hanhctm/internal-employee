import { expect, test } from '@playwright/test'
import path from 'node:path'
import { asUser, attendanceXlsx, FIXTURES, lateIncidents, mobile, sql, todayVN, waitMail } from './helpers'
import { importAttendance } from './pages/attendance-import'
import { openInboxItem } from './pages/inbox'

/**
 * Tech Stack 10.2 — luồng 4: đăng ký công bù kèm file kế hoạch → duyệt → nhập chấm công ngày bù → “Đã bù”.
 * Dữ liệu: nv14 (mã CC 1020, người duyệt manager2) có lượt trễ 18 phút trong tháng.
 * Buổi bù hôm nay 05:00–05:30 (trước ca 07:30, đã qua giờ khi chạy test) để có thể nhập chấm công ngay.
 */
test('công bù: đăng ký → duyệt → nhập chấm công → Đã bù', async ({ browser }) => {
  const t = todayVN()
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
  test.skip(now < '05:35', 'Buổi bù 05:00–05:30 hôm nay phải đã kết thúc')
  const late = (await lateIncidents('nv14@donvi.vn', t.ym)).find((l) => l.status === 'PENDING')
  expect(late, 'nv14 có lượt trễ PENDING').toBeTruthy()

  // 1. Nhân viên đăng ký trên điện thoại
  const emp = await asUser(browser, 'nv14@donvi.vn', mobile)
  await emp.page.goto(`/me/late/${late!.id}`)
  await emp.page.getByRole('link', { name: 'Đăng ký làm bù thay vì giải trình' }).click()
  await emp.page.waitForURL(/\/me\/makeup\/new\?late=/)
  await emp.page.getByRole('button', { name: 'Tiếp tục' }).click()
  await emp.page.fill('#mk-s-date-0', t.key)
  await emp.page.fill('#mk-s-start-0', '05:00')
  await emp.page.fill('#mk-s-end-0', '05:10')
  await expect(emp.page.getByRole('status').filter({ hasText: /còn thiếu 8 phút/i })).toBeVisible()
  await expect(emp.page.getByRole('button', { name: 'Gửi duyệt' })).toBeDisabled()
  await emp.page.fill('#mk-s-end-0', '05:30')
  await emp.page.fill('#mk-desc', 'Chuẩn bị hồ sơ chấm công và đối chiếu số liệu đầu ngày.')
  await emp.page.setInputFiles('#mk-file', path.join(FIXTURES, 'ke-hoach.pdf'))
  await expect(emp.page.getByText('ke-hoach.pdf')).toBeVisible()
  await emp.page.getByRole('button', { name: 'Gửi duyệt' }).click()
  await emp.page.waitForURL(/\/me\/makeup\/[0-9a-f-]{36}$/)
  const requestId = emp.page.url().split('/').pop()!

  // 2. Quản lý duyệt
  const mg = await asUser(browser, 'manager2@donvi.vn')
  await openInboxItem(mg.page, 'makeup', requestId)
  await expect(mg.page.getByRole('dialog').getByText('ke-hoach.pdf')).toBeVisible()
  await mg.page.getByRole('dialog').getByRole('button', { name: 'Duyệt', exact: true }).click()
  await expect(mg.page.locator('[data-sonner-toast]').filter({ hasText: 'Đã duyệt đăng ký công bù' }).first()).toBeVisible()
  expect(await waitMail('to:nv14@donvi.vn', /Đăng ký công bù: đã duyệt/)).toHaveLength(1)

  // 3. HR nhập chấm công có giờ vào/ra của buổi bù
  const file = await attendanceXlsx(`cc-bu-${t.key}.xlsx`, [['1020', t.vn, '04:58 05:31 16:35']])
  const hr = await asUser(browser, 'hr@donvi.vn')
  await importAttendance(hr.page, file)

  const [req] = await sql<{ status: string }>(`SELECT status::text AS status FROM makeup_requests WHERE id = $1`, [requestId])
  expect(req!.status).toBe('COMPLETED')
  await emp.page.goto(`/me/late/${late!.id}`)
  await expect(emp.page.getByText('Đã bù').first()).toBeVisible()
  expect(await waitMail('to:nv14@donvi.vn', /Đăng ký công bù: đã bù đủ/)).toHaveLength(1)
  expect([...emp.errors, ...mg.errors, ...hr.errors]).toEqual([])
  await Promise.all([emp.context.close(), mg.context.close(), hr.context.close()])
})
