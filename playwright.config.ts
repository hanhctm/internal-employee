import { defineConfig, devices } from '@playwright/test'

/**
 * E2E (Tech Stack 10.2). Chạy trên ứng dụng thật + worker + Mailpit với CSDL vừa seed dữ liệu thử:
 *   docker compose up -d            # postgres + mailpit
 *   npm run db:reset                # migrate + seed --test (dừng worker trước khi reset)
 *   npm run dev & npm run worker    # web :3000 + worker
 *   npm run test:e2e -- --trace off
 * Các luồng thay đổi dữ liệu nên chạy tuần tự (1 worker) và chỉ chạy lại sau khi reset CSDL.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.ts',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    viewport: { width: 1280, height: 860 },
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'off',
    // Máy đã có sẵn Chromium khác phiên bản Playwright: trỏ tới bằng PW_CHROMIUM_PATH
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
})
