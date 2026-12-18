import { expect, type Page } from '@playwright/test'

/** Nhân viên giải trình một lượt trễ tại /me/late/[id]. */
export async function explainLate(page: Page, lateId: string | null, content: string, reason = 'Giao thông/sự cố') {
  if (lateId) await page.goto(`/me/late/${lateId}`)
  await page.getByLabel(reason).check()
  await page.fill('#ex-content', content)
  await page.getByRole('button', { name: 'Gửi giải trình' }).click()
  await expect(page.getByText('Giải trình đã gửi')).toBeVisible()
}
