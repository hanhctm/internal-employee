/**
 * Seed hiệu năng (Plan Phase 11): bổ sung 11 tháng lịch sử cho đơn vị PERF do scripts/perf-attendance-import.ts tạo
 * (2.000 nhân viên + 1 tháng chấm công nhập qua job thật) → đủ 12 tháng: ngày công, lượt trễ, xếp loại các kỳ đã chốt.
 * Chỉ chạy trên CSDL cục bộ:
 *   npx tsx scripts/perf-attendance-import.ts 2000   # tạo người + đo nhập 1 tháng
 *   npx tsx scripts/perf-seed.ts                     # thêm 11 tháng lịch sử
 * Xóa dữ liệu đo bằng npm run db:reset.
 */
import pg from 'pg'

process.loadEnvFile?.('.env')
const url = process.env.DATABASE_URL
if (!url) throw new Error('Thiếu DATABASE_URL')
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
  console.error('Từ chối: chỉ seed đo tải trên CSDL cục bộ.')
  process.exit(1)
}

const c = new pg.Client({ connectionString: url })
await c.connect()
const t0 = Date.now()
const one = async <T>(sql: string, params: unknown[] = []) => (await c.query(sql, params)).rows[0] as T

const unit = await one<{ id: string } | undefined>(`SELECT id FROM org_units WHERE code = 'PERF'`)
if (!unit) throw new Error('Chưa có đơn vị PERF — chạy scripts/perf-attendance-import.ts trước.')
const { n } = await one<{ n: number }>(`SELECT count(*)::int AS n FROM employees WHERE org_unit_id = $1`, [unit.id])
const range = await one<{ first: string | null }>(
  `SELECT to_char(min(work_date), 'YYYY-MM-DD') AS first FROM attendance_days d JOIN employees e ON e.id = d.employee_id WHERE e.org_unit_id = $1`,
  [unit.id],
)
if (!range.first) throw new Error('Đơn vị PERF chưa có ngày công — chạy scripts/perf-attendance-import.ts trước.')
const shift = await one<{ id: string }>(`SELECT id FROM shifts ORDER BY created_at LIMIT 1`)

await c.query('BEGIN')
// Quản lý đơn vị = người đầu tiên (để có người duyệt / người xếp loại)
await c.query(
  `UPDATE org_units SET manager_employee_id = (SELECT id FROM employees WHERE org_unit_id = $1 ORDER BY code LIMIT 1) WHERE id = $1 AND manager_employee_id IS NULL`,
  [unit.id],
)
const mgr = await one<{ id: string }>(`SELECT manager_employee_id AS id FROM org_units WHERE id = $1`, [unit.id])
// Chạy lại được: xóa lịch sử đo tải cũ (trước khoảng đã nhập)
await c.query(`SET LOCAL app.allow_closed_period_edit = 'on'`)
for (const t of ['late_incidents', 'attendance_days'])
  await c.query(`DELETE FROM ${t} x USING employees e WHERE e.id = x.employee_id AND e.org_unit_id = $1 AND x.work_date < $2::date`, [unit.id, range.first])
await c.query(`DELETE FROM monthly_ratings WHERE org_unit_id = $1`, [unit.id])

// 1. Ngày công 11 tháng trước khoảng đã nhập: thứ 2–6, ~6% ngày đi trễ 6–45 phút
const days = await c.query(
  `INSERT INTO attendance_days (employee_id, work_date, day_type, shift_id, first_in, last_out, minutes_late)
   SELECT e.id, d::date, 'WORKDAY', $2,
          (d::date + time '07:30' + make_interval(mins => CASE WHEN r < 0.06 THEN 6 + floor(r * 650)::int ELSE -20 + floor(r * 18)::int END)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
          (d::date + time '16:35' + make_interval(mins => floor(r * 40)::int)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
          CASE WHEN r < 0.06 THEN 6 + floor(r * 650)::int ELSE 0 END
     FROM employees e
     CROSS JOIN generate_series(($3::date - interval '11 months')::date, $3::date - 1, interval '1 day') d
     CROSS JOIN LATERAL (SELECT random() + 0 * extract(doy FROM d) + 0 * length(e.code) AS r) x
    WHERE e.org_unit_id = $1 AND extract(isodow FROM d) <= 5
   ON CONFLICT DO NOTHING`,
  [unit.id, shift.id, range.first],
)

// 2. Lượt trễ tương ứng: phần lớn được chấp nhận, ~30% không chấp nhận / không giải trình
const lates = await c.query(
  `INSERT INTO late_incidents (employee_id, work_date, shift_start_at, first_in_at, minutes_late, status, explanation_due_at, approver_employee_id)
   SELECT d.employee_id, d.work_date, (d.work_date + time '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', d.first_in, d.minutes_late,
          (CASE WHEN random() < 0.7 THEN 'ACCEPTED' WHEN random() < 0.5 THEN 'REJECTED' ELSE 'EXPIRED' END)::late_status,
          (d.work_date + 2 + time '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', $2
     FROM attendance_days d JOIN employees e ON e.id = d.employee_id
    WHERE e.org_unit_id = $1 AND d.minutes_late > 0 AND d.work_date < $3::date
   ON CONFLICT DO NOTHING`,
  [unit.id, mgr.id, range.first],
)

// 3. Xếp loại các kỳ đã chốt trong 12 tháng gần nhất (A 85%, B 12%, C 3% có nhận xét)
const ratings = await c.query(
  `INSERT INTO monthly_ratings (period_id, employee_id, org_unit_id, rater_employee_id, suggested_grade, suggestion_reasons, grade, comment, rated_at)
   SELECT p.id, e.id, e.org_unit_id, $2, g.grade, jsonb_build_object('workDays', 22, 'lateCounted', 0, 'absentDays', 0, 'warningLevel', null, 'text', 'Dữ liệu đo tải'),
          g.grade, CASE WHEN g.grade = 'C' THEN 'Dữ liệu đo tải: vi phạm giờ giấc.' END, p.closed_at
     FROM rating_periods p
     CROSS JOIN employees e
     CROSS JOIN LATERAL (SELECT (CASE WHEN r < 0.85 THEN 'A' WHEN r < 0.97 THEN 'B' ELSE 'C' END)::grade AS grade FROM (SELECT random() + 0 * length(e.code) AS r) z) g
    WHERE e.org_unit_id = $1 AND p.status = 'CLOSED' AND p.month >= (date_trunc('month', now()) - interval '12 months')
   ON CONFLICT DO NOTHING`,
  [unit.id, mgr.id],
)
await c.query('COMMIT')
await c.query('ANALYZE attendance_days; ANALYZE late_incidents; ANALYZE monthly_ratings; ANALYZE employees')

console.info(
  `✓ PERF (${n} người): +${days.rowCount} ngày công, +${lates.rowCount} lượt trễ, +${ratings.rowCount} xếp loại trong ${((Date.now() - t0) / 1000).toFixed(1)}s`,
)
await c.end()
