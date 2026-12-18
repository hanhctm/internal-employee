import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'
import ExcelJS from 'exceljs'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

export const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000'
export const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025'
export const PASSWORD = 'Matkhau123'
export const FIXTURES = path.join(HERE, 'fixtures')
export const OUT = path.join(HERE, '..', '..', 'test-results', 'e2e-files')

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Ngày hôm nay theo giờ Việt Nam: { key: '2026-12-18', vn: '18/12/2026' }. */
export function todayVN() {
  const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
  const [y, m, d] = key.split('-')
  return { key, vn: `${d}/${m}/${y}`, ym: `${y}-${m}`, monthVN: `${m}/${y}` }
}

export async function login(page: Page, email: string, password = PASSWORD, expectUrl: RegExp = /\/(dashboard|welcome)/) {
  if (!page.url().includes('/login')) await page.goto('/login')
  await page.waitForLoadState('networkidle') // điền sau khi form đã hydrate
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type=submit]')
  await page.waitForURL(expectUrl)
}

/** Context + page mới đã đăng nhập, ghi lại lỗi JS để kiểm tra cuối test. */
export async function asUser(browser: Browser, email: string, opts: BrowserContextOptions = {}) {
  const context = await browser.newContext({ baseURL: BASE, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: 1280, height: 860 }, ...opts })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await login(page, email)
  return { context, page, errors }
}

export const mobile: BrowserContextOptions = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }

// ---------- Mailpit ----------
type MailSummary = { ID: string; Subject: string; To: { Address: string }[]; Cc?: { Address: string }[] | null; Snippet: string }

/** Tìm mail trong Mailpit; `subject` (regex) lọc chính xác thêm vì tìm kiếm của Mailpit là so khớp chuỗi con. */
export async function mails(query: string, subject?: RegExp): Promise<MailSummary[]> {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(query)}&limit=100`)
  const list = ((await r.json()) as { messages?: MailSummary[] }).messages ?? []
  return subject ? list.filter((m) => subject.test(m.Subject)) : list
}

export async function waitMail(query: string, subject?: RegExp, n = 1, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs
  for (;;) {
    const m = await mails(query, subject)
    if (m.length >= n || Date.now() > end) return m
    await sleep(1500)
  }
}

export async function mailBody(id: string) {
  const r = await fetch(`${MAILPIT}/api/v1/message/${id}`)
  return (await r.json()) as { Text: string; HTML: string; Subject: string }
}

/** Đường dẫn trong ứng dụng lấy từ link đầu tiên khớp mẫu trong mail (bỏ phần host). */
export async function linkInMail(id: string, pattern: RegExp) {
  const b = await mailBody(id)
  const hrefs = [...b.HTML.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'))
  const href = hrefs.find((h) => pattern.test(h)) ?? (b.Text.match(new RegExp(`https?://\\S*${pattern.source}\\S*`)) ?? [])[0]
  expect(href, `link ${pattern} trong mail`).toBeTruthy()
  return href!.replace(/^https?:\/\/[^/]+/, '')
}

// ---------- CSDL (chỉ để tra id / kiểm tra trạng thái — không ghi) ----------
let pool: pg.Pool | null = null
export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (!pool) {
    process.loadEnvFile?.(path.join(HERE, '..', '..', '.env'))
    pool = new pg.Pool({ connectionString: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL, max: 2 })
  }
  return (await pool.query(text, params)).rows as T[]
}

export async function lateIncidents(email: string, ym: string) {
  return sql<{ id: string; day: string; minutes: number; status: string }>(
    `SELECT l.id, to_char(l.work_date,'YYYY-MM-DD') AS day, l.minutes_late AS minutes, l.status::text AS status
       FROM late_incidents l JOIN users u ON u.employee_id = l.employee_id
      WHERE u.email = $1 AND to_char(l.work_date,'YYYY-MM') = $2 ORDER BY l.work_date`,
    [email, ym],
  )
}

export async function employeeIdOf(email: string) {
  const [r] = await sql<{ id: string }>(`SELECT employee_id AS id FROM users WHERE email = $1`, [email])
  return r!.id
}

// ---------- File chấm công ----------
/** Tạo file xlsx theo định dạng máy chấm công: Mã CC | Ngày (dd/mm/yyyy) | Giờ (nhiều giờ cách nhau bởi dấu cách). */
export async function attendanceXlsx(name: string, rows: [string, string, string][]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('ChamCong')
  ws.addRow(['Mã CC', 'Ngày', 'Giờ'])
  rows.forEach((r) => ws.addRow(r))
  const file = path.join(OUT, name)
  const fs = await import('node:fs/promises')
  await fs.mkdir(OUT, { recursive: true })
  await wb.xlsx.writeFile(file)
  return file
}

/** Thông báo lỗi trong nội dung trang (bỏ qua route announcer của Next.js). */
export const pageAlert = (page: Page) => page.locator('main [role=alert]')

/** Mở trang và chờ hydrate xong trước khi tương tác với form. */
export async function open(page: Page, url: string) {
  await page.goto(url)
  await page.waitForLoadState('networkidle')
}

export async function toast(page: Page, text: string | RegExp) {
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: text }).first()).toBeVisible()
}

export async function noHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
}
