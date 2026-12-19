'use server'

import { revalidatePath } from 'next/cache'
import { uuid } from '@/lib/schemas'
import { bulkMembersSchema, endMembershipSchema, membershipSchema, updateMembershipSchema } from '@/lib/schemas/employees'
import * as m from '@/server/services/memberships'
import * as mi from '@/server/services/membership-import'
import { runAction } from './_run'

const refresh = (employeeId?: string) => {
  revalidatePath('/unions', 'layout')
  if (employeeId) revalidatePath(`/employees/${employeeId}`)
}

export async function addMembershipAction(input: unknown) {
  return runAction(membershipSchema, input, async (actor, d) => {
    const id = await m.addMembership(actor, d)
    refresh(d.employeeId)
    return id
  }, { roles: ['HR'] })
}

export async function updateMembershipAction(input: unknown) {
  return runAction(updateMembershipSchema, input, async (actor, d) => {
    await m.updateMembership(actor, d)
    refresh()
    revalidatePath('/employees', 'layout')
    return null
  }, { roles: ['HR'] })
}

export async function endMembershipAction(input: unknown) {
  return runAction(endMembershipSchema, input, async (actor, d) => {
    await m.endMembership(actor, d)
    refresh()
    revalidatePath('/employees', 'layout')
    return null
  }, { roles: ['HR'] })
}

export async function bulkAddMembersAction(input: unknown) {
  return runAction(bulkMembersSchema, input, async (actor, d) => {
    const r = await m.bulkAddMembers(actor, d)
    refresh()
    return r
  }, { roles: ['HR'] })
}

export async function candidatesAction(orgId: unknown) {
  return runAction(uuid, orgId, (actor, id) => m.candidatesFor(actor, id), { roles: ['HR'] })
}

const toRows = (rows: mi.MembershipImportRow[]) => rows.map(({ row, code, fullName, org, action, errors }) => ({ row, code, fullName, detail: org, action, errors }))

export async function previewMembershipImportAction(fileId: unknown) {
  return runAction(uuid, fileId, async (actor, id) => {
    const p = await mi.previewMembershipImport(actor, id)
    return { rows: toRows(p.rows), total: p.total, creates: p.creates, skips: p.skips, errors: p.errors }
  }, { roles: ['HR'] })
}

export async function importMembershipsAction(fileId: unknown) {
  return runAction(uuid, fileId, async (actor, id) => {
    const r = await mi.importMemberships(actor, id)
    refresh()
    revalidatePath('/employees', 'layout')
    return { total: r.total, created: r.created, skipped: r.skipped, failed: r.failed, errorFileId: r.errorFileId }
  }, { roles: ['HR'] })
}
