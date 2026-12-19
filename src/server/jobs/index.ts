import { PgBoss } from 'pg-boss'

/** Tên queue (Tech Stack 9). */
export const QUEUES = {
  sendEmail: 'send-email',
  processAttendanceImport: 'process-attendance-import',
  evaluateLateWarnings: 'evaluate-late-warnings',
  reconcileMakeup: 'reconcile-makeup',
  explanationSweep: 'explanation-sweep',
  openRatingPeriod: 'open-rating-period',
  ratingReminders: 'rating-reminders',
  dailyAlerts: 'daily-alerts',
  purge: 'purge',
} as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]

/** Lịch cron theo giờ Asia/Ho_Chi_Minh (Tech Stack 9.2). */
export const CRONS: { name: QueueName; cron: string }[] = [
  { name: QUEUES.explanationSweep, cron: '0 * * * 1-6' },
  { name: QUEUES.openRatingPeriod, cron: '5 0 1 * *' },
  { name: QUEUES.ratingReminders, cron: '0 8 * * *' }, // ngày nhắc lấy từ Quy tắc (rating.reminderDays)
  { name: QUEUES.dailyAlerts, cron: '0 7 * * *' },
  { name: QUEUES.purge, cron: '30 2 * * *' },
]

export const PGBOSS_SCHEMA = 'pgboss'

export function createBoss(role: 'sender' | 'worker'): PgBoss {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('Thiếu DATABASE_URL')
  return new PgBoss({
    connectionString,
    schema: PGBOSS_SCHEMA,
    max: role === 'sender' ? 3 : 10,
    // Web chỉ gửi job; bảo trì và lịch cron do worker đảm nhiệm
    supervise: role === 'worker',
    schedule: role === 'worker',
    migrate: true,
    registerInstance: role === 'worker',
  })
}

export async function ensureQueues(boss: PgBoss) {
  const existing = new Set((await boss.getQueues()).map((q) => q.name))
  for (const name of Object.values(QUEUES)) {
    if (existing.has(name)) continue
    await boss.createQueue(name, name === QUEUES.processAttendanceImport ? { policy: 'singleton', expireInSeconds: 60 * 30 } : { expireInSeconds: 60 * 15 })
  }
}

const g = globalThis as unknown as { __boss?: Promise<PgBoss> }

/** pg-boss dùng để gửi job từ web (khởi động một lần, cache trên globalThis). */
export function senderBoss(): Promise<PgBoss> {
  g.__boss ??= (async () => {
    const boss = createBoss('sender')
    boss.on('error', () => undefined)
    await boss.start()
    await ensureQueues(boss)
    return boss
  })().catch((e) => {
    g.__boss = undefined
    throw e
  })
  return g.__boss
}

export async function sendJob(name: QueueName, data: object, options: { singletonKey?: string; startAfter?: number | Date } = {}): Promise<string | null> {
  const boss = await senderBoss()
  return boss.send(name, data, options)
}
