import type { Job, PgBoss } from 'pg-boss'
import { db } from '@/server/db'
import { MAX_EMAIL_ATTEMPTS, RETRY_DELAYS_SECONDS, sendOutboxEmail } from '@/server/email/outbox'
import { QUEUES } from '@/server/jobs'
import { logError } from '@/server/log'

const ratePerMinute = Math.max(1, Number(process.env.EMAIL_RATE_PER_MINUTE || 30))
const gapMs = Math.ceil(60_000 / ratePerMinute)
let lastSentAt = 0

/** Giới hạn tốc độ EMAIL_RATE_PER_MINUTE trong tiến trình worker (localConcurrency = 1). */
async function throttle() {
  const wait = lastSentAt + gapMs - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastSentAt = Date.now()
}

export function sendEmailHandler(boss: PgBoss) {
  return async (jobs: Job<{ id: string }>[]) => {
    for (const job of jobs) {
      await throttle()
      try {
        await sendOutboxEmail(job.data.id)
      } catch (e) {
        const row = await db.emailOutbox.findUnique({ where: { id: job.data.id }, select: { status: true, attempts: true } })
        if (row?.status === 'PENDING' && row.attempts < MAX_EMAIL_ATTEMPTS) {
          const delay = RETRY_DELAYS_SECONDS[row.attempts - 1] ?? RETRY_DELAYS_SECONDS.at(-1)!
          await boss.send(QUEUES.sendEmail, { id: job.data.id }, { startAfter: delay })
        } else logError('worker/send-email', e, { outboxId: job.data.id })
      }
    }
  }
}
