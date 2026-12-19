import { expect, test } from '@playwright/test'
import { asUser, employeeIdOf, sql } from './helpers'

/**
 * Tech Stack 10.2 — luồng 7 + Backend Schema 5 (chính sách truy cập) ở mức trang và API.
 * Mức service, mỗi dòng của Backend Schema 5 có test tích hợp (npm run test:int).
 */
const ALL = ['nv01', 'manager', 'hr', 'leader', 'admin'] as const
type Who = (typeof ALL)[number]
const ROUTES: Record<string, readonly Who[]> = {
  '/dashboard': ALL, '/me/profile': ALL, '/me/attendance': ALL, '/me/makeup': ALL, '/me/makeup/new': ALL, '/me/trips': ALL, '/notifications': ALL, '/account': ALL, '/help': ALL,
  '/inbox': ['manager', 'hr', 'leader'], '/team/attendance': ['manager', 'hr', 'leader'], '/team/warnings': ['manager', 'hr', 'leader'], '/ratings': ['manager', 'hr', 'leader'],
  '/employees': ['manager', 'hr', 'leader'], '/employees/new': ['hr'], '/employees/import': ['hr'], '/profile-requests': ['hr'],
  '/unions': ['hr', 'leader'], '/unions/import': ['hr'], '/trips': ['hr', 'leader'], '/trips/new': ['hr'], '/awards': ['hr', 'leader'], '/awards/new': ['hr'], '/awards/eligibility': ['hr'],
  '/attendance/imports': ['hr'], '/attendance/late': ['hr'], '/attendance/leaves': ['hr'], '/attendance/leaves/import': ['hr'], '/reports': ['hr', 'leader'],
  '/admin/org-units': ['admin', 'hr'], '/admin/users': ['admin', 'hr'], '/admin/shifts': ['admin'], '/admin/holidays': ['admin', 'hr'], '/admin/rules': ['admin'],
  '/admin/catalogs': ['admin'], '/admin/email-templates': ['admin'], '/admin/email-outbox': ['admin'], '/admin/audit-log': ['admin', 'hr'],
}
const API: Record<string, readonly Who[]> = {
  '/api/exports/employees': ['manager', 'hr', 'leader'],
  '/api/exports/late': ['manager', 'hr', 'leader'],
  '/api/audit-log': ['admin', 'hr'],
}

for (const who of ALL) {
  test(`ma trận quyền trang + API: ${who}`, async ({ browser }) => {
    const u = await asUser(browser, `${who}@donvi.vn`)
    const mismatch: string[] = []
    for (const [route, allowed] of Object.entries(ROUTES)) {
      const r = await u.page.goto(route)
      const denied = /\/403|\/login/.test(u.page.url()) || r?.status() === 403
      if ((r?.status() ?? 500) >= 500 || allowed.includes(who) === denied) mismatch.push(`${route} → ${r?.status()} ${u.page.url()}`)
    }
    for (const [url, allowed] of Object.entries(API)) {
      const r = await u.page.request.get(url)
      const denied = r.status() === 403 || r.status() === 401
      if (r.status() >= 500 || allowed.includes(who) === denied) mismatch.push(`${url} → ${r.status()}`)
    }
    expect(mismatch).toEqual([])
    expect(u.errors).toEqual([])
    await u.context.close()
  })
}

test('MANAGER không mở được hồ sơ ngoài đơn vị (403), mở được trong đơn vị', async ({ browser }) => {
  const outside = await employeeIdOf('nv01@donvi.vn') // đơn vị do hr quản lý
  const inside = await employeeIdOf('nv05@donvi.vn')
  const mg = await asUser(browser, 'manager@donvi.vn')
  await mg.page.goto(`/employees/${outside}`)
  await expect(mg.page.getByText('Bạn không có quyền xem nội dung này.')).toBeVisible()
  // Bản ghi không tồn tại cũng trả cùng thông điệp/404 — không tiết lộ tồn tại
  await mg.page.goto('/employees/00000000-0000-4000-8000-000000000000')
  await expect(mg.page.getByText(/Bạn không có quyền xem nội dung này.|Không tìm thấy trang./)).toBeVisible()
  await mg.page.goto(`/employees/${inside}`)
  await expect(mg.page.getByRole('heading', { level: 1 })).toBeVisible()
  // Tab nhạy cảm không có cho MANAGER
  await mg.page.goto(`/employees/${inside}?tab=identity`)
  await expect(mg.page.getByText('Số CCCD')).toHaveCount(0)
  await mg.context.close()
})

test('HR không có party.view không thấy trường Đảng viên; HR có quyền thì thấy', async ({ browser }) => {
  const id = await employeeIdOf('manager@donvi.vn') // là Đảng viên trong seed
  const hr2 = await asUser(browser, 'hr2@donvi.vn')
  await hr2.page.goto(`/employees/${id}?tab=unions`)
  await expect(hr2.page.locator('main')).toBeVisible()
  await expect(hr2.page.getByText('Ngày vào Đảng')).toHaveCount(0)
  await expect(hr2.page.getByText('Số thẻ Đảng viên')).toHaveCount(0)
  await expect(hr2.page.getByText('Đảng Cộng sản Việt Nam')).toHaveCount(0)
  await hr2.page.goto('/employees')
  await expect(hr2.page.locator('main')).not.toContainText('Đảng viên')
  await hr2.context.close()

  const hr = await asUser(browser, 'hr@donvi.vn')
  await hr.page.goto(`/employees/${id}?tab=unions`)
  await expect(hr.page.getByText('Ngày vào Đảng')).toBeVisible()
  await hr.context.close()
  const [log] = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM audit_logs WHERE action = 'party.view' AND entity_id = $1`, [id])
  expect(log!.n).toBeGreaterThan(0)
})

test('file đính kèm theo quyền của bản ghi sở hữu', async ({ browser }) => {
  const [f] = await sql<{ id: string }>(
    `SELECT f.id FROM files f JOIN users u ON u.employee_id = f.owner_employee_id WHERE u.email = 'nv21@donvi.vn' LIMIT 1`,
  )
  test.skip(!f, 'seed không có file của nv21')
  const other = await asUser(browser, 'nv01@donvi.vn')
  const r = await other.page.request.get(`/api/files/${f!.id}`)
  expect([403, 404]).toContain(r.status())
  await other.context.close()
  const owner = await asUser(browser, 'nv21@donvi.vn')
  expect((await owner.page.request.get(`/api/files/${f!.id}`)).status()).toBe(200)
  await owner.context.close()
})
