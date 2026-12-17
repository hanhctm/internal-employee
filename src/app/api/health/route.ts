import { healthStatus } from '@/server/services/health'

export const dynamic = 'force-dynamic'

/** Giám sát: CSDL + nhịp tim worker (ghi mỗi phút). */
export async function GET() {
  const s = await healthStatus()
  return Response.json(s, { status: s.db && s.worker ? 200 : 503, headers: { 'cache-control': 'no-store' } })
}
