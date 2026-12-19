import type { Job, PgBoss } from 'pg-boss'
import { db } from '@/server/db'
import { MAX_EMAIL_ATTEMPTS, RETRY_DELAYS_SECONDS, sendOutboxEmail } from '@/server/email/outbox'
import { QUEUES } from '@/server/jobs'
import { logError } from '@/server/log'
import { getRulesAt } from '@/server/services/rules'

/** EMAIL_RATE_PER_MINUTE = trần theo giới hạn của máy chủ mail (CNTT đặt); không đặt thì không giới hạn thêm. */
const CAP = Number(process.env.EMAIL_RATE_PER_MINUTE) > 0 ? Number(process.env.EMAIL_RATE_PER_MINUTE) : Infinity
/** Dự phòng khi chưa đọc được Quy tắc. */
const FALLBACK_RATE = Number.isFinite(CAP) ? CAP : 30
const RATE_REFRESH_MS = 60_000
let rate = { perMinute: FALLBACK_RATE, loadedAt: 0 }
let lastSentAt = 0

/** Tốc độ gửi = Quy tắc đang áp dụng (Quản trị › Quy tắc › Tốc độ gửi mail tối đa), không vượt trần EMAIL_RATE_PER_MINUTE; đọc lại mỗi phút. */
async function ratePerMinute(): Promise<number> {
  if (Date.now() - rate.loadedAt > RATE_REFRESH_MS) {
    try {
      rate = { perMinute: Math.min((await getRulesAt()).email.ratePerMinute, CAP), loadedAt: Date.now() }
    } catch (e) {
      logError('worker/send-email', e, { step: 'load-rate' })
      rate = { perMinute: FALLBACK_RATE, loadedAt: Date.now() }
    }
  }
  return rate.perMinute
}

/** Giới hạn tốc độ gửi trong tiến trình worker (localConcurrency = 1). */
async function throttle() {
  const gapMs = Math.ceil(60_000 / (await ratePerMinute()))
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
