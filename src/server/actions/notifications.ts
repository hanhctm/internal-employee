'use server'

import { revalidatePath } from 'next/cache'
import { z } from '@/lib/schemas'
import { markAllRead, markRead } from '@/server/services/notifications'
import { runAction } from './_run'

export async function markNotificationReadAction(id: string) {
  return runAction(z.string().uuid(), id, async (actor, nid) => {
    await markRead(actor, nid)
    revalidatePath('/notifications')
    return null
  })
}

export async function markAllNotificationsReadAction() {
  return runAction(z.undefined(), undefined, async (actor) => {
    await markAllRead(actor)
    revalidatePath('/notifications')
    return null
  })
}
