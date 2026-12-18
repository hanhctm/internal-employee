'use server'

import { revalidatePath } from 'next/cache'
import { awardTypeSchema, countrySchema, deleteCatalogSchema, lateReasonSchema, unionOrgSchema } from '@/lib/schemas/catalog'
import { deleteCatalogItem, upsertAwardType, upsertCountry, upsertLateReason, upsertUnionOrg } from '@/server/services/catalogs'
import { runAction } from './_run'

const done = <T>(v: T) => {
  revalidatePath('/admin/catalogs')
  return v
}
const admin = { roles: ['ADMIN' as const] }

export const upsertUnionOrgAction = async (input: unknown) => runAction(unionOrgSchema, input, async (a, d) => done(await upsertUnionOrg(a, d)), admin)
export const upsertAwardTypeAction = async (input: unknown) => runAction(awardTypeSchema, input, async (a, d) => done(await upsertAwardType(a, d)), admin)
export const upsertLateReasonAction = async (input: unknown) => runAction(lateReasonSchema, input, async (a, d) => done(await upsertLateReason(a, d)), admin)
export const upsertCountryAction = async (input: unknown) => runAction(countrySchema, input, async (a, d) => done(await upsertCountry(a, d)), admin)
export const deleteCatalogItemAction = async (input: unknown) => runAction(deleteCatalogSchema, input, async (a, d) => done(await deleteCatalogItem(a, d.kind, d.id)), admin)
