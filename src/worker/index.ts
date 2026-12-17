/**
 * Tiến trình worker (Tech Stack 9): pg-boss + handler từng queue + cron theo giờ Việt Nam.
 *   dev:  npm run worker   (tsx watch)
 *   prod: npm run worker:prod   (bundle dist/worker/index.js)
 */
import type { PgBoss } from 'pg-boss'
import { db } from '@/server/db'
import { CRONS, QUEUES, createBoss, ensureQueues, type QueueName } from '@/server/jobs'
import { logError, logInfo } from '@/server/log'
import { TZ } from '@/lib/time'
import { sendEmailHandler } from './handlers/send-email'
import { purgeHandler } from './handlers/purge'
import { registerBusinessHandlers } from './handlers/business'

type Handler = (jobs: { data: unknown }[]) => Promise<unknown>

async function heartbeat() {
  await db.$executeRaw`INSERT INTO worker_heartbeat (id, beat_at) VALUES (1, now()) ON CONFLICT (id) DO UPDATE SET beat_at = now()`
}

async function main() {
  const boss = createBoss('worker')
  boss.on('error', (e) => logError('worker/pg-boss', e))
  await boss.start()
  await ensureQueues(boss)

  const handlers = new Map<QueueName, { handler: Handler; batchSize?: number; localConcurrency?: number }>()
  handlers.set(QUEUES.sendEmail, { handler: sendEmailHandler(boss) as Handler, batchSize: 1, localConcurrency: 1 })
  handlers.set(QUEUES.purge, { handler: purgeHandler })
  registerBusinessHandlers(handlers as Map<QueueName, { handler: Handler }>, boss)

  for (const [name, h] of handlers) {
    await boss.work(name, { batchSize: h.batchSize ?? 1, localConcurrency: h.localConcurrency ?? 1, pollingIntervalSeconds: 2 }, async (jobs) => {
      try {
        return await h.handler(jobs)
      } catch (e) {
        logError(`worker/${name}`, e)
        throw e
      }
    })
  }

  // Lịch cron: chỉ đặt cho queue đã có handler
  for (const c of CRONS) {
    if (handlers.has(c.name)) await boss.schedule(c.name, c.cron, {}, { tz: TZ })
    else await boss.unschedule(c.name).catch(() => undefined)
  }

  await heartbeat()
  const beat = setInterval(() => void heartbeat().catch((e) => logError('worker/heartbeat', e)), 60_000)
  logInfo('worker', `started: ${[...handlers.keys()].join(', ')}`)

  const shutdown = async (signal: string) => {
    logInfo('worker', `stopping (${signal})`)
    clearInterval(beat)
    await boss.stop({ graceful: true, timeout: 20_000 }).catch(() => undefined)
    await db.$disconnect()
    process.exit(0)
  }
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))
}

export type { PgBoss }

main().catch((e) => {
  logError('worker', e)
  process.exit(1)
})
