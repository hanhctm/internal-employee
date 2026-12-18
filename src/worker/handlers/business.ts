import type { PgBoss } from 'pg-boss'
import { QUEUES, type QueueName } from '@/server/jobs'
import { logInfo } from '@/server/log'
import { processAttendanceImport } from '@/server/services/attendance-import'
import { explanationSweep } from '@/server/services/late'
import { reconcileOverdueMakeup } from '@/server/services/makeup'
import { evaluateWarnings } from '@/server/services/warnings'
import { openRatingPeriod, ratingReminders } from '@/server/services/ratings'
import { tripDailySweep } from '@/server/services/trips'
import { sendHrDigest } from '@/server/services/insights'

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
  // Đánh giá lại ngưỡng cảnh báo theo yêu cầu (bình thường đã chạy ngay sau mỗi chuyển trạng thái)
  handlers.set(QUEUES.evaluateLateWarnings, {
    handler: async (jobs) => {
      for (const j of jobs) {
        const { employeeId, month } = j.data as { employeeId: string; month: string }
        await evaluateWarnings(employeeId, month)
      }
    },
  })
  handlers.set(QUEUES.reconcileMakeup, {
    handler: async () => {
      const n = await reconcileOverdueMakeup()
      if (n) logInfo('worker/reconcile-makeup', `${n} buổi bù đã đối chiếu`)
    },
  })
  // daily-alerts (07:00): buổi bù quá 2 ngày chưa có dữ liệu; trạng thái chuyến công tác + hạn báo cáo; mail tổng hợp HR
  handlers.set(QUEUES.dailyAlerts, {
    handler: async () => {
      const n = await reconcileOverdueMakeup()
      const t = await tripDailySweep()
      // CCCD/hộ chiếu sắp hết hạn, Đoàn viên đủ tuổi, Đảng viên dự bị > 12 tháng, yêu cầu chờ duyệt → daily-hr-digest
      const d = await sendHrDigest()
      logInfo('worker/daily-alerts', `buổi bù đối chiếu: ${n}; chuyến đổi trạng thái: ${t.changed}, mail báo cáo: ${t.mails}; digest HR: ${d}`)
    },
  })
  // Ngày 1, 00:05: mở kỳ xếp loại tháng trước (idempotent)
  handlers.set(QUEUES.openRatingPeriod, {
    handler: async () => {
      const r = await openRatingPeriod()
      logInfo('worker/open-rating-period', `${r.created} dòng, ${r.mails} mail, bỏ qua ${r.skipped.length}`)
    },
  })
  handlers.set(QUEUES.ratingReminders, {
    handler: async () => {
      const n = await ratingReminders()
      logInfo('worker/rating-reminders', `${n} mail nhắc`)
    },
  })
}
