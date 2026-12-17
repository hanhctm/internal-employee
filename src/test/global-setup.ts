import { execSync } from 'node:child_process'

/** Reset CSDL test một lần cho cả lượt chạy (scripts/db-reset.ts chỉ chấp nhận CSDL cục bộ). */
export default function setup() {
  execSync('npx tsx scripts/db-reset.ts', { stdio: 'inherit', env: { ...process.env } })
}
