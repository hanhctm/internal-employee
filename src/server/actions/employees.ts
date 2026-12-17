'use server'

import { revalidatePath } from 'next/cache'
import { z, uuid } from '@/lib/schemas'
import { contactSchema, dependentSchema, employeeSchema, identityUpsertSchema, markLeftSchema } from '@/lib/schemas/employees'
import { requestIp } from '@/server/auth'
import * as employees from '@/server/services/employees'
import * as identity from '@/server/services/identity'
import * as importer from '@/server/services/employee-import'
import { runAction } from './_run'

const refresh = (id?: string) => {
  revalidatePath('/employees')
  if (id) revalidatePath(`/employees/${id}`)
  revalidatePath('/me/profile')
}

export async function createEmployeeAction(input: unknown) {
  return runAction(employeeSchema.safeExtend({ createAccount: z.boolean().default(false) }), input, async (actor, d) => {
    const { createAccount, ...data } = d
    const id = await employees.createEmployee(actor, data, { createAccount })
    refresh()
    return id
  }, { roles: ['HR'] })
}

export async function updateEmployeeAction(id: string, input: unknown) {
  return runAction(employeeSchema, input, async (actor, d) => {
    await employees.updateEmployee(actor, z.string().uuid().parse(id), d)
    refresh(id)
    return null
  }, { roles: ['HR'] })
}

/** Liên lạc: chính mình (/me/profile) hoặc HR. */
export async function updateContactAction(employeeId: string, input: unknown) {
  return runAction(contactSchema, input, async (actor, d) => {
    await employees.updateContact(actor, z.string().uuid().parse(employeeId), d)
    refresh(employeeId)
    return null
  })
}

export async function upsertIdentityAction(employeeId: string, input: unknown) {
  return runAction(identityUpsertSchema, input, async (actor, d) => {
    await identity.upsertIdentity(actor, z.string().uuid().parse(employeeId), d)
    refresh(employeeId)
    return null
  }, { roles: ['HR'] })
}

export async function upsertDependentAction(employeeId: string, dependentId: string | null, input: unknown) {
  return runAction(dependentSchema, input, async (actor, d) => {
    await identity.upsertDependent(actor, z.string().uuid().parse(employeeId), dependentId ? z.string().uuid().parse(dependentId) : null, d)
    refresh(employeeId)
    return null
  }, { roles: ['HR'] })
}

export async function removeDependentAction(input: unknown) {
  return runAction(z.object({ employeeId: uuid, id: uuid }), input, async (actor, d) => {
    await identity.removeDependent(actor, d.employeeId, d.id)
    refresh(d.employeeId)
    return null
  }, { roles: ['HR'] })
}

export async function markEmployeeLeftAction(input: unknown) {
  return runAction(markLeftSchema, input, async (actor, d) => {
    await employees.markEmployeeLeft(actor, d)
    refresh(d.employeeId)
    return null
  }, { roles: ['HR'] })
}

/** revealMyCccd / revealEmployeeCccd: trả số đầy đủ, ghi audit pii.view. */
export async function revealNumberAction(input: unknown) {
  return runAction(
    z.object({ kind: z.enum(['cccd', 'dependent']), employeeId: uuid, dependentId: uuid.optional() }),
    input,
    async (actor, d) => identity.revealNumber(actor, d, await requestIp()),
  )
}

export async function dependentForEditAction(input: unknown) {
  return runAction(z.object({ employeeId: uuid, id: uuid }), input, async (actor, d) => {
    const dep = await identity.dependentForEdit(actor, d.employeeId, d.id)
    return { ...dep, idNumberEnc: undefined }
  })
}

export async function previewImportAction(input: unknown) {
  return runAction(z.object({ fileId: uuid, mode: z.enum(['create', 'upsert']) }), input, (actor, d) => importer.previewEmployeeImport(actor, d.fileId, d.mode), { roles: ['HR'] })
}

export async function importEmployeesAction(input: unknown) {
  return runAction(z.object({ fileId: uuid, mode: z.enum(['create', 'upsert']), sendActivation: z.boolean() }), input, async (actor, d) => {
    const r = await importer.importEmployees(actor, d)
    refresh()
    return r
  }, { roles: ['HR'] })
}

export async function markProfileReviewedAction() {
  return runAction(z.undefined(), undefined, async (actor) => {
    await employees.markProfileReviewed(actor)
    return null
  })
}

export async function skipWelcomeAction() {
  return runAction(z.undefined(), undefined, async (actor) => {
    await employees.skipWelcome(actor)
    return null
  })
}

