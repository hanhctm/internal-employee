import { expect, test } from '@playwright/test'
import { login, mailBody, mails, open, pageAlert, PASSWORD, waitMail } from './helpers'

/** Tech Stack 10.2 — luồng 8: đăng nhập, đăng xuất, đặt lại mật khẩu, khóa sau 5 lần sai. */
test.describe('Xác thực', () => {
  test('đăng nhập, sai mật khẩu, đăng xuất, quay lại trang cần đăng nhập', async ({ page }) => {
    await open(page, '/me/profile')
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fme%2Fprofile/)

    await page.fill('#email', 'nv03@donvi.vn')
    await page.fill('#password', 'SaiMatKhau1')
    await page.click('button[type=submit]')
    await expect(pageAlert(page)).toContainText(/không đúng/i)
    await expect(page).toHaveURL(/\/login/)

    await page.fill('#password', PASSWORD)
    await page.click('button[type=submit]')
    await page.waitForURL(/\/me\/profile/)

    await page.getByRole('button', { name: 'Menu tài khoản' }).click()
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click()
    await page.waitForURL(/\/login/)
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('đặt lại mật khẩu qua mail; link chỉ dùng một lần', async ({ page }) => {
    const email = 'nv22@donvi.vn'
    await open(page, '/forgot-password')
    await page.fill('#email', email)
    await page.click('button[type=submit]')
    await expect(page.getByText(/Nếu email tồn tại/)).toBeVisible()
    // Email không tồn tại → cùng thông điệp (không lộ tài khoản)
    await open(page, '/forgot-password')
    await page.fill('#email', 'khongtontai@donvi.vn')
    await page.click('button[type=submit]')
    await expect(page.getByText(/Nếu email tồn tại/)).toBeVisible()

    const [m] = await waitMail(`to:${email}`, /Đặt lại mật khẩu/)
    expect(m, 'mail đặt lại mật khẩu').toBeTruthy()
    const text = (await mailBody(m!.ID)).Text
    const link = text.match(/https?:\/\/[^\s]+\/reset-password\/[A-Za-z0-9_-]+/)?.[0]
    expect(link).toBeTruthy()
    const path = link!.replace(/^https?:\/\/[^/]+/, '')

    await open(page, path)
    await page.fill('#password', 'Matkhau456')
    await page.fill('#confirm', 'Matkhau456')
    await page.click('button[type=submit]')
    await page.waitForURL(/\/login/)

    await open(page, path)
    await page.fill('#password', 'Matkhau789')
    await page.fill('#confirm', 'Matkhau789')
    await page.click('button[type=submit]')
    await expect(page.locator('main [role=status], main [role=alert]').first()).toContainText(/hết hạn|đã được sử dụng|không hợp lệ/i)

    await open(page, '/login')
    await page.fill('#email', email)
    await page.fill('#password', PASSWORD)
    await page.click('button[type=submit]')
    await expect(pageAlert(page)).toBeVisible()
    await login(page, email, 'Matkhau456')
    expect(await mails(`to:khongtontai@donvi.vn`)).toHaveLength(0)
  })

  test('khóa tài khoản 15 phút sau 5 lần sai, kể cả khi nhập đúng', async ({ page }) => {
    const email = 'nv23@donvi.vn'
    await open(page, '/login')
    for (let i = 0; i < 5; i++) {
      await page.fill('#email', email)
      await page.fill('#password', `Sai${i}matkhau`)
      await page.click('button[type=submit]')
      // React reset form khi action xong: mật khẩu trống, email được giữ lại
      await expect(page.locator('#password')).toHaveValue('')
      await expect(page.locator('#email')).toHaveValue(email)
      await expect(pageAlert(page)).toContainText(/không đúng|tạm khóa/)
    }
    await page.fill('#email', email)
    await page.fill('#password', PASSWORD)
    await page.click('button[type=submit]')
    await expect(pageAlert(page)).toContainText('Tài khoản tạm khóa 15 phút')
    await expect(page).toHaveURL(/\/login/)
  })
})
