'use server'

import { revalidatePath } from 'next/cache'
import { uuid } from '@/lib/schemas'
import { profileChangeSchema, reviewSchema } from '@/lib/schemas/employees'
import * as requests from '@/server/services/profile-requests'
import { runAction } from './_run'

export async function requestProfileChangeAction(input: unknown) {
  return runAction(profileChangeSchema, input, async (actor, d) => {
    const id = await requests.requestProfileChange(actor, d)
    revalidatePath('/me/profile')
    revalidatePath('/profile-requests')
    return id
  })
}

export async function cancelProfileChangeAction(id: unknown) {
  return runAction(uuid, id, async (actor, d) => {
    await requests.cancelProfileChange(actor, d)
    revalidatePath('/me/profile')
    return null
  })
}

export async function getProfileRequestAction(id: unknown) {
  return runAction(uuid, id, (actor, d) => requests.getProfileRequest(actor, d))
}

export async function reviewProfileChangeAction(input: unknown) {
  return runAction(reviewSchema, input, async (actor, d) => {
    await requests.reviewProfileChange(actor, d)
    revalidatePath('/profile-requests')
    revalidatePath('/inbox')
    return null
  }, { roles: ['HR'] })
}

