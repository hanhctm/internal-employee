'use server'

import { revalidatePath } from 'next/cache'
import { z, uuid } from '@/lib/schemas'
import { orgUnitSchema } from '@/lib/schemas/employees'
import * as org from '@/server/services/org-units'
import { runAction } from './_run'

export async function upsertOrgUnitAction(input: unknown) {
  return runAction(orgUnitSchema, input, async (actor, d) => {
    const id = await org.upsertOrgUnit(actor, d)
    revalidatePath('/admin/org-units')
    return id
  }, { roles: ['ADMIN'] })
}

export async function moveOrgUnitAction(input: unknown) {
  return runAction(z.object({ id: uuid, parentId: uuid }), input, async (actor, d) => {
    await org.moveOrgUnit(actor, d.id, d.parentId)
    revalidatePath('/admin/org-units')
    return null
  }, { roles: ['ADMIN'] })
}
