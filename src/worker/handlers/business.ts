import type { PgBoss } from 'pg-boss'
import { QUEUES, type QueueName } from '@/server/jobs'
import { logInfo } from '@/server/log'
import { processAttendanceImport } from '@/server/services/attendance-import'
import { explanationSweep } from '@/server/services/late'

type Handler = (jobs: { data: unknown }[]) => Promise<unknown>

/** Handler nghiệp vụ theo queue (Tech Stack 9). */
export function registerBusinessHandlers(handlers: Map<QueueName, { handler: Handler }>, boss: PgBoss) {
  void boss
  handlers.set(QUEUES.processAttendanceImport, {
    handler: async (jobs) => {
      for (const j of jobs) {
        const { importId } = j.data as { importId: string }
        const s = await processAttendanceImport(importId)
        logInfo('worker/import', `${importId}: ${s.inserted} punch mới, ${s.newLateIncidents} lượt trễ, ${s.emailsQueued} mail`)
      }
    },
  })
  handlers.set(QUEUES.explanationSweep, {
    handler: async () => {
      const r = await explanationSweep()
      if (r.expired || r.reminded) logInfo('worker/explanation-sweep', `expired=${r.expired} reminded=${r.reminded}`)
    },
  })
}
