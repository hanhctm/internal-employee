/**
 * Đo thời gian tải trang theo PRD 9 (trang < 2 s; danh sách 2.000 nhân viên phân trang < 1 s) trên seed đo tải.
 * Chạy với bản build production (next build && next start) để số đo sát thực tế:
 *   PERF_BASE_URL=http://localhost:3100 npx tsx scripts/perf-pages.ts
 * Mỗi trang: 1 lần làm nóng + 3 lần đo; báo trung vị thời gian phản hồi máy chủ (TTFB) và tới sự kiện load.
 */
import { chromium, type Page } from '@playwright/test'

const BASE = process.env.PERF_BASE_URL ?? 'http://localhost:3100'
const PASSWORD = process.env.PERF_PASSWORD ?? 'Matkhau123'
const ym = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()).slice(0, 7)
const [y, m] = ym.split('-').map(Number) as [number, number]
const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`

const PAGES: Record<string, { routes: string[]; listTarget?: string[] }> = {
  'hr@donvi.vn': {
    routes: ['/dashboard', '/employees', '/employees?page=40', '/employees?q=đo tải 1999', '/inbox', `/team/attendance?month=${ym}`, `/attendance/late?month=${ym}`, `/team/warnings?month=${prev}`, `/ratings/${prev}`, '/awards/eligibility', '/unions', '/reports', '/admin/audit-log'],
    listTarget: ['/employees', '/employees?page=40', '/employees?q=đo tải 1999'],
  },
  'leader@donvi.vn': { routes: ['/dashboard'] },
  'nv01@donvi.vn': { routes: ['/dashboard', '/me/attendance', '/me/profile'] },
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

async function measure(page: Page, route: string) {
  const runs: { ttfb: number; load: number }[] = []
  for (let i = 0; i < 4; i++) {
    await page.goto(BASE + route, { waitUntil: 'load' })
    const t = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
      return { ttfb: n.responseStart - n.requestStart, load: n.loadEventEnd - n.startTime }
    })
    if (i > 0) runs.push(t)
  }
  return { ttfb: median(runs.map((r) => r.ttfb)), load: median(runs.map((r) => r.load)) }
}

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {})
const rows: string[] = []
let fail = 0
for (const [email, cfg] of Object.entries(PAGES)) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  const page = await ctx.newPage()
  await page.goto(BASE + '/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#email', email)
  await page.fill('#password', PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(/dashboard|welcome/)
  for (const r of cfg.routes) {
    const t = await measure(page, r)
    const limit = cfg.listTarget?.includes(r) ? 1000 : 2000
    const ok = t.load < limit
    if (!ok) fail++
    rows.push(`| ${email.split('@')[0]} | ${r} | ${t.ttfb.toFixed(0)} | ${t.load.toFixed(0)} | < ${limit} | ${ok ? 'Đạt' : 'CHƯA ĐẠT'} |`)
  }
  // Xuất Excel danh sách nhân sự (2.000+ dòng)
  if (email.startsWith('hr')) {
    const t = Date.now()
    const res = await page.request.get(BASE + '/api/exports/employees')
    const ms = Date.now() - t
    rows.push(`| hr | /api/exports/employees (${res.status()}, ${Math.round((await res.body()).length / 1024)} KB) | — | ${ms} | — | — |`)
  }
  await ctx.close()
}
await browser.close()
console.info('| Vai trò | Trang | TTFB (ms) | Load (ms) | Mục tiêu (ms) | Kết quả |\n|---|---|---|---|---|---|\n' + rows.join('\n'))
process.exit(fail ? 1 : 0)
