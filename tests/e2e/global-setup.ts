import { BASE, MAILPIT, sql } from './helpers'

/** Kiểm tra môi trường E2E trước khi chạy: web, worker (qua /api/health), Mailpit và CSDL vừa seed. */
export default async function globalSetup() {
  const health = await fetch(`${BASE}/api/health`).catch(() => null)
  if (!health?.ok) throw new Error(`Không mở được ${BASE}/api/health — hãy chạy web (npm run dev) và worker (npm run worker).`)
  const mp = await fetch(`${MAILPIT}/api/v1/messages?limit=1`).catch(() => null)
  if (!mp?.ok) throw new Error(`Không kết nối được Mailpit ở ${MAILPIT}.`)
  const [fresh] = await sql<{ n: number }>(
    `SELECT count(*)::int AS n FROM late_incidents l JOIN users u ON u.employee_id = l.employee_id
      WHERE u.email = 'nv15@donvi.vn' AND l.status = 'PENDING' AND l.work_date >= date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
  )
  if (!fresh || fresh.n !== 3) throw new Error('CSDL không ở trạng thái vừa seed — chạy npm run db:reset (dừng worker trước), rồi chạy lại.')
  // Worker gửi mail có giới hạn tốc độ; chờ hàng đợi sau seed gửi hết để mail của test không bị trễ
  for (let i = 0; ; i++) {
    const [q] = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM email_outbox WHERE status = 'PENDING'`)
    if (!q || q.n === 0) break
    // eslint-disable-next-line no-console -- thông báo tiến trình cho người chạy test
    if (i === 0) console.info(`Chờ ${q.n} mail trong hàng đợi gửi xong…`)
    if (i > 240) throw new Error('Hàng đợi mail không giảm — kiểm tra worker và Mailpit.')
    await new Promise((r) => setTimeout(r, 2000))
  }
  // Mail cũ không ảnh hưởng vì các test lọc theo người nhận + tiêu đề, nhưng xóa cho dễ đọc khi gỡ lỗi
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' })
}
