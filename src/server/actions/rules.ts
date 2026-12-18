'use server'

import { revalidatePath } from 'next/cache'
import { saveRuleSetSchema } from '@/lib/schemas/rules'
import { saveRuleSet } from '@/server/services/rules'
import { runAction } from './_run'

export async function saveRuleSetAction(input: unknown) {
  return runAction(
    saveRuleSetSchema,
    input,
    async (actor, data) => {
      const r = await saveRuleSet(actor, data)
      revalidatePath('/admin/rules')
      return r
    },
    { roles: ['ADMIN'] },
  )
}
