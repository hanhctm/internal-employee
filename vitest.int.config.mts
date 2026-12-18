import { defineConfig } from 'vitest/config'
import path from 'node:path'

/**
 * Test tích hợp (npm run test:int): chạy service thật trên CSDL test (docker-compose.test.yml, cổng 5433).
 * globalSetup xóa sạch + migrate + seed test trước mỗi lần chạy.
 */
try {
  process.loadEnvFile('.env')
} catch {
  /* CI truyền biến môi trường trực tiếp */
}
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://ie:ie@localhost:5433/internal_employee_test'
process.env.DATABASE_URL = TEST_DATABASE_URL

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    include: ['src/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: process.env.SKIP_RESET ? [] : ['src/test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 180_000,
    env: {
      TZ: 'UTC',
      DATABASE_URL: TEST_DATABASE_URL,
      FILE_STORAGE_DIR: './data/test-files',
      // Không gửi mail thật trong test tích hợp
      SMTP_HOST: process.env.TEST_SMTP_HOST ?? 'localhost',
      SMTP_PORT: process.env.TEST_SMTP_PORT ?? '1026',
    },
  },
})
