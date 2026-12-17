import { db } from '@/server/db'
import { loadActor, type Actor } from '@/server/actor'

/** Actor dựng từ tài khoản seed test (vd. 'hr' → hr@donvi.vn). */
export async function actorOf(login: string): Promise<Actor> {
  const u = await db.user.findUniqueOrThrow({ where: { email: `${login}@donvi.vn` }, select: { id: true } })
  const a = await loadActor(u.id)
  if (!a) throw new Error(`Không dựng được actor ${login}`)
  return a
}

export async function employeeIdOf(login: string): Promise<string> {
  const u = await db.user.findUniqueOrThrow({ where: { email: `${login}@donvi.vn` }, select: { employeeId: true } })
  return u.employeeId!
}

/** Bản sao Actor với quyền bổ sung bị gỡ (giả lập HR không có PII_VIEW/PARTY_VIEW). */
export function without(actor: Actor, ...perms: ('PII_VIEW' | 'PARTY_VIEW')[]): Actor {
  const permissions = new Set(actor.permissions)
  for (const p of perms) permissions.delete(p)
  return { ...actor, permissions }
}
