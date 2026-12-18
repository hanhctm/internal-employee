import { requireApiActor } from '@/server/auth'
import { auditCsv, parseAuditFilter } from '@/server/services/audit-log'
import { todayKey } from '@/lib/time'

export const dynamic = 'force-dynamic'

/** GET /api/audit-log?… — xuất CSV nhật ký kiểm toán theo bộ lọc (ADMIN; HR chỉ sự kiện nghiệp vụ). */
export async function GET(request: Request) {
  const actor = await requireApiActor({ roles: ['ADMIN', 'HR'] })
  if (actor instanceof Response) return actor
  const csv = await auditCsv(actor, parseAuditFilter(new URL(request.url).searchParams))
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="nhat-ky-${todayKey()}.csv"`, 'Cache-Control': 'no-store' } })
}
