import { z } from 'zod'
import { ruleSetSchema } from '@/server/rules/rule-set'
import { dateKey } from './index'

/** Form /admin/rules: ruleSetSchema + ràng buộc giữa các trường (ngưỡng tăng dần, mã quy tắc không trùng). */
export const saveRuleSetSchema = z.object({
  effectiveFrom: dateKey,
  config: ruleSetSchema.superRefine((c, ctx) => {
    const [l1, l2, l3] = c.warningLevels
    if (!l1?.minCounted) ctx.addIssue({ code: 'custom', path: ['warningLevels', 0, 'minCounted'], message: 'Nhập số lượt tính ngưỡng của mức 1.' })
    if (!l2?.minCounted) ctx.addIssue({ code: 'custom', path: ['warningLevels', 1, 'minCounted'], message: 'Nhập số lượt tính ngưỡng của mức 2.' })
    if (l1?.minCounted && l2?.minCounted && l2.minCounted <= l1.minCounted)
      ctx.addIssue({ code: 'custom', path: ['warningLevels', 1, 'minCounted'], message: 'Mức 2 phải lớn hơn mức 1.' })
    if (!l3?.consecutiveMonthsAtLevel2) ctx.addIssue({ code: 'custom', path: ['warningLevels', 2, 'consecutiveMonthsAtLevel2'], message: 'Nhập số tháng liên tiếp ở mức 2.' })
    if (c.explanationReminderAfterWorkingDays >= c.explanationDeadlineWorkingDays)
      ctx.addIssue({ code: 'custom', path: ['explanationReminderAfterWorkingDays'], message: 'Phải nhắc trước khi hết hạn giải trình.' })
    const seen = new Set<string>()
    c.rating.rules.forEach((r, i) => {
      if (seen.has(r.code)) ctx.addIssue({ code: 'custom', path: ['rating', 'rules', i, 'code'], message: 'Mã quy tắc bị trùng.' })
      seen.add(r.code)
      if (r.ifAbsentDaysGte == null && r.ifLateCountedGte == null && r.orLateCountedGte == null && r.ifWarningLevelGte == null)
        ctx.addIssue({ code: 'custom', path: ['rating', 'rules', i, 'code'], message: 'Quy tắc cần ít nhất một điều kiện.' })
    })
  }),
})
export type SaveRuleSetInput = z.infer<typeof saveRuleSetSchema>
