'use server'

import { revalidatePath } from 'next/cache'
import { z } from '@/lib/schemas'
import { createUserSchema, grantPermissionSchema } from '@/lib/schemas/auth'
import * as accounts from '@/server/services/accounts'
import { runAction } from './_run'

const done = <T>(v: T) => {
  revalidatePath('/admin/users')
  return v
}

export async function createUserAction(input: unknown) {
  return runAction(createUserSchema, input, async (actor, data) => done(await accounts.createUser(actor, data)), { roles: ['ADMIN', 'HR'] })
}

export async function setRolesAction(input: unknown) {
  return runAction(
    z.object({ userId: z.string().min(1), roles: z.array(z.enum(['HR', 'LEADER', 'ADMIN'])) }),
    input,
    async (actor, d) => done(await accounts.setRoles(actor, d.userId, d.roles)),
    { roles: ['ADMIN'] },
  )
}

export async function grantPermissionAction(input: unknown) {
  return runAction(grantPermissionSchema, input, async (actor, d) => done(await accounts.grantPermission(actor, d)), { roles: ['ADMIN'] })
}

export async function revokePermissionAction(permissionId: string) {
  return runAction(z.string().uuid(), permissionId, async (actor, id) => done(await accounts.revokePermission(actor, id)), { roles: ['ADMIN'] })
}

export async function setUserActiveAction(input: unknown) {
  return runAction(z.object({ userId: z.string().min(1), active: z.boolean() }), input, async (actor, d) => done(await accounts.setUserActive(actor, d.userId, d.active)), {
    roles: ['ADMIN'],
  })
}

export async function resendActivationAction(userId: string) {
  return runAction(z.string().min(1), userId, async (actor, id) => done(await accounts.resendActivation(actor, id)), { roles: ['ADMIN', 'HR'] })
}
