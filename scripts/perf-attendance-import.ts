/**
 * Đo hiệu năng nhập chấm công (PRD 9: 1 tháng của 2.000 người, ~44.000 dòng, < 2 phút).
 * Tạo đơn vị PERF với N nhân viên + tài khoản, sinh file CSV một dòng/người/ngày (giờ vào + giờ ra chung một ô),
 * rồi chạy đúng job process-attendance-import. Chỉ chạy trên CSDL cục bộ, nên dùng CSDL test:
 *   DATABASE_URL=postgresql://ie:ie@localhost:5433/internal_employee_test npx tsx scripts/perf-attendance-import.ts [N]
 * Chạy lại `npm run test:int` (hoặc db:reset trên CSDL đó) để xóa dữ liệu đo.
 */
import { randomUUID } from 'node:crypto'

process.loadEnvFile?.('.env')
const url = process.env.DATABASE_URL
if (!url) throw new Error('Thiếu DATABASE_URL')
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
  console.error('Từ chối: chỉ đo trên CSDL cục bộ.')
  process.exit(1)
}

const { db } = await import('../src/server/db')
const storage = await import('../src/server/storage')
const { processAttendanceImport } = await import('../src/server/services/attendance-import')
const { addDaysKey, eachDayKey, isoWeekday, todayKey, dbDate } = await import('../src/lib/time')

const N = Number(process.argv[2] ?? 2000)
const to = addDaysKey(todayKey(), -1)
const from = addDaysKey(to, -29)
const root = await db.orgUnit.findFirstOrThrow({ where: { parentId: null } })
const hr = await db.user.findFirstOrThrow({ where: { roles: { some: { role: 'HR' } } } })

const existing = await db.orgUnit.findUnique({ where: { code: 'PERF' } })
if (!existing) {
  const unit = await db.orgUnit.create({ data: { code: 'PERF', name: 'Đơn vị đo tải', parentId: root.id, sortOrder: 99 } })
  const t0 = Date.now()
  const emps = Array.from({ length: N }, (_, i) => ({
    id: randomUUID(),
    code: `PF${String(i + 1).padStart(5, '0')}`,
    attendanceCode: `P${i + 1}`,
    fullName: `Nhân viên đo tải ${i + 1}`,
    dob: dbDate('1995-01-01'),
    gender: (i % 2 ? 'FEMALE' : 'MALE') as 'FEMALE' | 'MALE',
    orgUnitId: unit.id,
    position: 'Công nhân',
    phone: `07${String(i).padStart(8, '0')}`,
    emailWork: `pf${String(i + 1).padStart(5, '0')}@perf.local`,
    hireDate: dbDate('2020-01-01'),
  }))
  for (let i = 0; i < emps.length; i += 1000) await db.employee.createMany({ data: emps.slice(i, i + 1000) })
  await db.user.createMany({ data: emps.map((e) => ({ id: randomUUID(), name: e.fullName, email: e.emailWork, employeeId: e.id })) })
  console.info(`✓ Tạo ${N} nhân viên + tài khoản trong ${((Date.now() - t0) / 1000).toFixed(1)}s`)
}

// File: mỗi người mỗi ngày làm việc một dòng “mã;ngày;giờ vào giờ ra”; ~8% số ngày đi trễ
let seed = 42
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
const days = eachDayKey(from, to).filter((d) => isoWeekday(d) <= 5)
const pad = (n: number) => String(n).padStart(2, '0')
const lines: string[] = ['Mã;Ngày;Giờ']
let lateDays = 0
for (let i = 1; i <= N; i++)
  for (const d of days) {
    const late = rnd() < 0.08
    if (late) lateDays++
    const inMin = late ? 7 * 60 + 36 + Math.floor(rnd() * 40) : 7 * 60 + 10 + Math.floor(rnd() * 25)
    const outMin = 17 * 60 + Math.floor(rnd() * 30)
    lines.push(`P${i};${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)};${pad(Math.floor(inMin / 60))}:${pad(inMin % 60)} ${pad(Math.floor(outMin / 60))}:${pad(outMin % 60)}`)
  }
const csv = Buffer.from(lines.join('\n') + '\n', 'utf8')
const key = `import/${to.slice(0, 4)}/${to.slice(5, 7)}/${randomUUID()}.csv`
await storage.put(key, csv)
const file = await db.file.create({
  data: { storageKey: key, originalName: 'perf.csv', mimeType: 'text/csv', sizeBytes: csv.length, sha256: '0'.repeat(64), category: 'import', uploadedBy: hr.id },
})
const imp = await db.attendanceImport.create({ data: { fileId: file.id, source: 'FILE', createdBy: hr.id } })
console.info(`• File: ${lines.length - 1} dòng (${(csv.length / 1024).toFixed(0)} KB), ${days.length} ngày làm việc ${from} → ${to}, ~${lateDays} ngày trễ`)

const t = Date.now()
const stats = await processAttendanceImport(imp.id)
const sec = (Date.now() - t) / 1000
console.info(`✓ Xử lý xong trong ${sec.toFixed(1)}s: ${stats.inserted} punch mới, ${stats.days} ngày công, ${stats.newLateIncidents} lượt trễ, ${stats.emailsQueued} mail, ${stats.warnings.length} cảnh báo`)
console.info(sec < 120 ? '✓ Đạt mục tiêu < 2 phút' : '✗ CHƯA đạt mục tiêu < 2 phút')
await db.$disconnect()
process.exit(sec < 120 ? 0 : 1)
