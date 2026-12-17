import { cache } from 'react'
import { db } from '@/server/db'
import { ruleSetSchema, type RuleSet } from '@/server/rules/rule-set'
import { dbDate, todayKey, type DateKey } from '@/lib/time'

/** Bản quy tắc có effective_from lớn nhất ≤ date (Backend Schema 6.3). */
export async function getRulesAt(date: DateKey = todayKey()): Promise<RuleSet> {
  const row = await db.ruleSet.findFirst({
    where: { effectiveFrom: { lte: dbDate(date) } },
    orderBy: { effectiveFrom: 'desc' },
  })
  if (!row) throw new Error('Chưa có cấu hình quy tắc (rule_sets). Hãy chạy npm run db:seed.')
  return ruleSetSchema.parse(row.config)
}

/** Cache trong phạm vi 1 request React. */
export const getRules = cache(getRulesAt)
