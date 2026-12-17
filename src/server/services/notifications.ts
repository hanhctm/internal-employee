import { db } from '@/server/db'
import type { Actor } from '@/server/actor'

export async function recentNotifications(actor: Actor, take = 10) {
  const [items, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: actor.userId }, orderBy: { createdAt: 'desc' }, take }),
    db.notification.count({ where: { userId: actor.userId, readAt: null } }),
  ])
  return { unread, items }
}

export async function listNotifications(actor: Actor, opts: { page: number; unreadOnly?: boolean; pageSize?: number }) {
  const pageSize = opts.pageSize ?? 25
  const where = { userId: actor.userId, ...(opts.unreadOnly ? { readAt: null } : {}) }
  const [total, rows] = await Promise.all([
    db.notification.count({ where }),
    db.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (opts.page - 1) * pageSize, take: pageSize }),
  ])
  return { total, rows, page: opts.page, pageSize }
}

export async function markRead(actor: Actor, id: string) {
  await db.notification.updateMany({ where: { id, userId: actor.userId, readAt: null }, data: { readAt: new Date() } })
}

export async function markAllRead(actor: Actor) {
  await db.notification.updateMany({ where: { userId: actor.userId, readAt: null }, data: { readAt: new Date() } })
}
