/**
 * Làm sạch CSDL dev/test: xóa schema public + pgboss, chạy lại 16 migration, seed test.
 * Chỉ chạy với CSDL ở localhost/127.0.0.1 và NODE_ENV khác production.
 *   npm run db:reset
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

process.loadEnvFile?.('.env')
const url = process.env.DATABASE_URL
if (!url) throw new Error('Thiếu DATABASE_URL')
const host = new URL(url).hostname
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', 'postgres', 'db'].includes(host)) {
  console.error(`Từ chối reset: CSDL ${host} không phải CSDL cục bộ.`)
  process.exit(1)
}

const client = new pg.Client({ connectionString: url })
await client.connect()
await client.query('DROP SCHEMA IF EXISTS pgboss CASCADE; DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;')
await client.end()
console.info(`✓ Đã xóa dữ liệu ${host}`)
execSync('npx prisma migrate deploy', { stdio: 'inherit' })
execSync('npx tsx --env-file-if-exists=.env prisma/seed.ts --test', { stdio: 'inherit' })
