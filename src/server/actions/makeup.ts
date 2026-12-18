'use server'

import { revalidatePath } from 'next/cache'
import { uuid } from '@/lib/schemas'
import { makeupDecisionSchema, makeupSchema, shortfallSchema } from '@/lib/schemas/makeup'
import * as mk from '@/server/services/makeup'
import { runAction } from './_run'

const touch = (id?: string) => {
  revalidatePath('/me/makeup')
  if (id) revalidatePath(`/me/makeup/${id}`)
  revalidatePath('/me/attendance')
  revalidatePath('/inbox')
  revalidatePath('/dashboard')
}

export async function saveMakeupAction(input: unknown) {
  return runAction(makeupSchema, input, async (actor, d) => {
    const r = d.id ? await mk.updateMakeupRequest(actor, { ...d, id: d.id }) : await mk.createMakeupRequest(actor, d)
    touch(r.id)
    return r
  })
}

export async function cancelMakeupAction(id: unknown) {
  return runAction(uuid, id, async (actor, d) => {
    await mk.cancelMakeupRequest(actor, d)
    touch(d)
  })
}

export async function getMakeupAction(id: unknown) {
  return runAction(uuid, id, (actor, d) => mk.getMakeup(actor, d))
}

export async function decideMakeupAction(input: unknown) {
  return runAction(makeupDecisionSchema, input, async (actor, d) => {
    const r = await mk.decideMakeup(actor, d)
    touch(d.id)
    return r
  })
}

export async function confirmShortfallAction(input: unknown) {
  return runAction(shortfallSchema, input, async (actor, d) => {
    const r = await mk.confirmShortfall(actor, d)
    touch(d.id)
    return r
  })
}
