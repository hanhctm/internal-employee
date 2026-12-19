import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { asUser, employeeIdOf, mobile, noHorizontalOverflow } from './helpers'

/**
 * Plan Phase 11: axe không có lỗi serious/critical; mọi màn EMPLOYEE ở 360px và mọi màn HR ở 1280px không tràn ngang;
 * điều hướng bằng bàn phím.
 */
async function audit(page: Page, route: string) {
  await page.goto(route)
  await page.waitForLoadState('networkidle')
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const bad = r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${route} [${v.impact}] ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
  const overflow = (await noHorizontalOverflow(page)) ? [] : [`${route} tràn ngang (scrollWidth ${await page.evaluate(() => document.documentElement.scrollWidth)})`]
  return [...bad, ...overflow]
}

test('trang công khai', async ({ page }) => {
  const problems: string[] = []
  for (const route of ['/login', '/forgot-password']) problems.push(...(await audit(page, route)))
  await page.setViewportSize({ width: 360, height: 780 })
  for (const route of ['/login', '/forgot-password']) problems.push(...(await audit(page, route)))
  expect(problems).toEqual([])
})

test('EMPLOYEE ở 360px', async ({ browser }) => {
  const u = await asUser(browser, 'nv21@donvi.vn', mobile)
  const problems: string[] = []
  for (const route of ['/dashboard', '/me/profile', '/me/profile?tab=identity', '/me/profile?tab=dependents', '/me/profile?tab=unions', '/me/profile?tab=ratings', '/me/attendance', '/me/makeup', '/me/makeup/new', '/me/trips', '/notifications', '/account', '/help'])
    problems.push(...(await audit(u.page, route)))
  expect(problems).toEqual([])
  expect(u.errors).toEqual([])
  await u.context.close()
})

test('HR ở 1280px', async ({ browser }) => {
  const u = await asUser(browser, 'hr@donvi.vn')
  const id = await employeeIdOf('nv02@donvi.vn')
  const problems: string[] = []
  for (const route of [
    '/dashboard', '/inbox', '/employees', `/employees/${id}`, `/employees/${id}?tab=identity`, `/employees/${id}?tab=unions`, `/employees/${id}?tab=attendance`, `/employees/${id}?tab=history`,
    '/employees/new', '/employees/import', '/profile-requests', '/team/attendance', '/team/warnings', '/ratings', '/attendance/imports', '/attendance/late', '/attendance/leaves', '/attendance/leaves/import',
    '/unions', '/unions/import', '/help', '/trips', '/trips/new', '/awards', '/awards/new', '/awards/eligibility', '/reports', '/admin/org-units', '/admin/users', '/admin/holidays', '/admin/audit-log',
  ])
    problems.push(...(await audit(u.page, route)))
  expect(problems).toEqual([])
  expect(u.errors).toEqual([])
  await u.context.close()
})

test('MANAGER, LEADER, ADMIN ở 1280px', async ({ browser }) => {
  const problems: string[] = []
  const pages: Record<string, string[]> = {
    'manager@donvi.vn': ['/dashboard', '/inbox', '/team/attendance', '/team/warnings', '/ratings', '/employees'],
    'leader@donvi.vn': ['/dashboard', '/employees', '/unions', '/trips', '/awards', '/reports'],
    'admin@donvi.vn': ['/admin/org-units', '/admin/users', '/admin/shifts', '/admin/holidays', '/admin/rules', '/admin/catalogs', '/admin/email-templates', '/admin/email-outbox', '/admin/audit-log'],
  }
  for (const [email, routes] of Object.entries(pages)) {
    const u = await asUser(browser, email)
    for (const r of routes) problems.push(...(await audit(u.page, r)))
    expect(u.errors).toEqual([])
    await u.context.close()
  }
  expect(problems).toEqual([])
})

test('bàn phím: bỏ qua menu, mở hộp việc và drawer, đóng bằng Esc', async ({ browser }) => {
  const u = await asUser(browser, 'manager2@donvi.vn')
  await u.page.goto('/inbox')
  await u.page.keyboard.press('Tab')
  const first = u.page.locator(':focus')
  await expect(first).toHaveText(/Bỏ qua|nội dung chính/i)
  await u.page.keyboard.press('Enter')
  await expect(u.page.locator('main')).toBeFocused()
  // Hàng trong bảng hộp việc truy cập được bằng Tab + Enter
  const row = u.page.locator('tbody tr[tabindex="0"], tbody tr a, tbody tr button').first()
  await row.focus()
  await u.page.keyboard.press('Enter')
  await expect(u.page.getByRole('dialog')).toBeVisible()
  await u.page.keyboard.press('Escape')
  await expect(u.page.getByRole('dialog')).toHaveCount(0)
  await u.context.close()
})
