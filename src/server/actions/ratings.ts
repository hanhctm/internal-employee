'use server'

import { revalidatePath } from 'next/cache'
import { closePeriodSchema, periodMonthSchema, reassignRaterSchema, reopenPeriodSchema, setRatingSchema } from '@/lib/schemas/rating'
import * as rt from '@/server/services/ratings'
import { runAction } from './_run'

const touch = (month: string) => {
  revalidatePath('/ratings')
  revalidatePath(`/ratings/${month}`)
  revalidatePath('/dashboard')
}

/** Lưu tự động một dòng — không revalidate để không làm mất trạng thái đang gõ. */
export async function setRatingAction(input: unknown) {
  return runAction(setRatingSchema, input, (actor, d) => rt.setRating(actor, d))
}

export async function applySuggestionsAction(input: unknown) {
  return runAction(periodMonthSchema, input, async (actor, d) => {
    const r = await rt.applySuggestions(actor, d.month)
    touch(d.month)
    return r
  })
}

export async function submitRatingsAction(input: unknown) {
  return runAction(periodMonthSchema, input, async (actor, d) => {
    const r = await rt.submitRatings(actor, d.month)
    touch(d.month)
    return r
  })
}

export async function remindRatersAction(input: unknown) {
  return runAction(periodMonthSchema, input, (actor, d) => rt.remindRaters(actor, d.month), { roles: ['HR'] })
}

export async function closePeriodAction(input: unknown) {
  return runAction(
    closePeriodSchema,
    input,
    async (actor, d) => {
      const r = await rt.closePeriod(actor, d)
      touch(d.month)
      return r
    },
    { roles: ['HR'] },
  )
}

export async function reopenPeriodAction(input: unknown) {
  return runAction(
    reopenPeriodSchema,
    input,
    async (actor, d) => {
      await rt.reopenPeriod(actor, d)
      touch(d.month)
    },
    { roles: ['HR'] },
  )
}

export async function reassignRaterAction(input: unknown) {
  return runAction(
    reassignRaterSchema,
    input,
    async (actor, d) => {
      const r = await rt.reassignRater(actor, d)
      touch(d.month)
      return r
    },
    { roles: ['HR'] },
  )
}
