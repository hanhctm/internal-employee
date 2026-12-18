import { expect, type Page } from '@playwright/test'
import path from 'node:path'

/** Trang “Nhập chấm công” của HR: tải file → xem trước → xác nhận → chờ lô xong. Trả về số liệu của lô. */
export async function importAttendance(page: Page, file: string) {
  await page.goto('/attendance/imports')
  await page.getByRole('button', { name: 'Nhập file chấm công' }).click()
  await page.setInputFiles('#ai-file', file)
  await expect(page.getByRole('dialog').getByText(path.basename(file))).toBeVisible()
  await page.getByRole('button', { name: 'Xem trước' }).click()
  await page.getByRole('button', { name: 'Xác nhận nhập' }).click()
  await page.waitForURL(/\/attendance\/imports\/[0-9a-f-]{36}/)
  await expect(page.getByText('Xong lúc')).toBeVisible({ timeout: 90_000 })
  const stats: Record<string, string> = {}
  for (const d of await page.locator('dl > div').all()) {
    stats[((await d.locator('dt').textContent()) ?? '').trim()] = ((await d.locator('dd').textContent()) ?? '').trim()
  }
  return stats
}
