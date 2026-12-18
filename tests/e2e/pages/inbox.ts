import { expect, type Page } from '@playwright/test'

/** Hộp việc “Cần xử lý” — mở thẳng drawer của một mục theo ?id=type:uuid. */
export async function openInboxItem(page: Page, type: 'late' | 'makeup' | 'profile', id: string) {
  await page.goto(`/inbox?type=${type}&id=${type}:${id}`)
  await expect(page.getByRole('dialog')).toBeVisible()
}

export async function acceptLate(page: Page, lateId: string) {
  await openInboxItem(page, 'late', lateId)
  await page.getByRole('dialog').getByRole('button', { name: 'Chấp nhận', exact: true }).click()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Đã chấp nhận giải trình của' }).first()).toBeVisible()
}

export async function rejectLate(page: Page, lateId: string, note: string) {
  await openInboxItem(page, 'late', lateId)
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'Không chấp nhận', exact: true }).click()
  await page.fill('#lr-note', note)
  await dlg.getByRole('button', { name: 'Xác nhận không chấp nhận' }).click()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Đã không chấp nhận giải trình của' }).first()).toBeVisible()
}
