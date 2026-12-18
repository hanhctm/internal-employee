'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { uuid } from '@/lib/schemas'
import { awardDecisionSchema, awardImportSchema, awardUpdateSchema, resolveCodesSchema } from '@/lib/schemas/award'
import * as aw from '@/server/services/awards'
import { runAction } from './_run'

const touch = () => {
  revalidatePath('/awards')
  revalidatePath('/awards/eligibility')
}

export async function createAwardDecisionAction(input: unknown) {
  return runAction(
    awardDecisionSchema,
    input,
    async (actor, d) => {
      const r = await aw.createAwardDecision(actor, d)
      touch()
      return r
    },
    { roles: ['HR'] },
  )
}

export async function updateAwardAction(input: unknown) {
  return runAction(
    awardUpdateSchema,
    input,
    async (actor, d) => {
      await aw.updateAward(actor, d)
      touch()
    },
    { roles: ['HR'] },
  )
}

export async function deleteAwardAction(input: unknown) {
  return runAction(
    z.object({ id: uuid }),
    input,
    async (actor, d) => {
      const r = await aw.deleteAward(actor, d.id)
      touch()
      return r
    },
    { roles: ['HR'] },
  )
}

export async function resolveCodesAction(input: unknown) {
  return runAction(resolveCodesSchema, input, (actor, d) => aw.resolveEmployeeCodes(actor, d.text), { roles: ['HR'] })
}

export async function codesFromExcelAction(input: unknown) {
  return runAction(awardImportSchema, input, (actor, d) => aw.codesFromExcel(actor, d.fileId), { roles: ['HR'] })
}
