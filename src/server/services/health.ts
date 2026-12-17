import { db } from '@/server/db'

export async function healthStatus() {
  let dbOk = false
  let workerBeatAt: Date | null = null
  try {
    const rows = await db.$queryRaw<{ beat_at: Date }[]>`SELECT beat_at FROM worker_heartbeat WHERE id = 1`
    dbOk = true
    workerBeatAt = rows[0]?.beat_at ?? null
  } catch {
    dbOk = false
  }
  const workerOk = workerBeatAt ? Date.now() - workerBeatAt.getTime() < 3 * 60_000 : false
  return { db: dbOk, worker: workerOk, workerBeatAt }
}
