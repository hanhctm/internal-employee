'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { uuid } from '@/lib/schemas'
import { actualReturnSchema, cancelTripSchema, memberCheckSchema, passportSchema, tripReportSchema, tripSchema } from '@/lib/schemas/trip'
import * as tr from '@/server/services/trips'
import { runAction } from './_run'

const touch = (id?: string) => {
  revalidatePath('/trips')
  if (id) revalidatePath(`/trips/${id}`)
  revalidatePath('/me/trips')
  revalidatePath('/dashboard')
}

export async function upsertPassportAction(input: unknown) {
  return runAction(
    passportSchema,
    input,
    async (actor, d) => {
      const r = await tr.upsertPassport(actor, d)
      revalidatePath(`/employees/${d.employeeId}`)
      return r
    },
    { roles: ['HR'] },
  )
}

export async function memberChecksAction(input: unknown) {
  return runAction(memberCheckSchema, input, (actor, d) => tr.memberChecks(actor, d), { roles: ['HR', 'LEADER'] })
}

export async function saveTripAction(input: unknown) {
  return runAction(
    tripSchema,
    input,
    async (actor, d) => {
      const r = d.id ? await tr.updateTrip(actor, { ...d, id: d.id }) : await tr.createTrip(actor, d)
      touch(r.id)
      return r
    },
    { roles: ['HR'] },
  )
}

export async function cancelTripAction(input: unknown) {
  return runAction(
    cancelTripSchema,
    input,
    async (actor, d) => {
      await tr.cancelTrip(actor, d)
      touch(d.id)
    },
    { roles: ['HR'] },
  )
}

export async function setActualReturnAction(input: unknown) {
  return runAction(
    actualReturnSchema,
    input,
    async (actor, d) => {
      await tr.setActualReturn(actor, d)
      touch(d.id)
    },
    { roles: ['HR'] },
  )
}

export async function submitTripReportAction(input: unknown) {
  return runAction(tripReportSchema, input, async (actor, d) => {
    const r = await tr.submitTripReport(actor, d)
    touch(d.tripId)
    return r
  })
}

export async function getTripAction(input: unknown) {
  return runAction(z.object({ id: uuid }), input, (actor, d) => tr.getTrip(actor, d.id))
}
