import { requireApiActor } from '@/server/auth'
import { searchEmployees } from '@/server/services/employees'

export const dynamic = 'force-dynamic'

/** GET /api/employees/search?q= — ô tìm trên top bar (Backend Schema 7). Không tìm theo CCCD. */
export async function GET(request: Request) {
  const actor = await requireApiActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  if (actor instanceof Response) return actor
  const q = (new URL(request.url).searchParams.get('q') ?? '').slice(0, 80)
  const rows = await searchEmployees(actor, q)
  return Response.json(rows, { headers: { 'cache-control': 'no-store' } })
}
