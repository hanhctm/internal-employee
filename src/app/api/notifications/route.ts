import { requireApiActor } from '@/server/auth'
import { recentNotifications } from '@/server/services/notifications'

export const dynamic = 'force-dynamic'

/** GET /api/notifications — 10 thông báo gần nhất + số chưa đọc (chuông, làm mới 60 giây). */
export async function GET() {
  const actor = await requireApiActor()
  if (actor instanceof Response) return actor
  const data = await recentNotifications(actor)
  return Response.json(data, { headers: { 'cache-control': 'no-store' } })
}
