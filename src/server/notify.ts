import { db, type Tx } from '@/server/db'

export type NotificationInput = { type: string; title: string; body?: string | null; link?: string | null }

/** Tạo thông báo trong app cho danh sách user (App Flow 9.2). */
export async function notify(userIds: (string | null | undefined)[], n: NotificationInput, tx: Tx = db): Promise<void> {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x)))]
  if (!ids.length) return
  await tx.notification.createMany({ data: ids.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link ?? null })) })
}

/** Tài khoản (đang hoạt động) của các nhân viên. */
export async function usersOfEmployees(employeeIds: (string | null | undefined)[], tx: Tx = db) {
  const ids = [...new Set(employeeIds.filter((x): x is string => Boolean(x)))]
  if (!ids.length) return []
  return tx.user.findMany({ where: { employeeId: { in: ids }, isActive: true }, select: { id: true, email: true, name: true, employeeId: true } })
}

export async function usersWithRole(role: 'HR' | 'LEADER' | 'ADMIN', tx: Tx = db) {
  return tx.user.findMany({ where: { isActive: true, roles: { some: { role } } }, select: { id: true, email: true, name: true, employeeId: true } })
}

/** Thông báo + trả email người nhận (để gửi mail kèm). */
export async function notifyEmployees(employeeIds: (string | null | undefined)[], n: NotificationInput, tx: Tx = db) {
  const users = await usersOfEmployees(employeeIds, tx)
  await notify(
    users.map((u) => u.id),
    n,
    tx,
  )
  return users
}
