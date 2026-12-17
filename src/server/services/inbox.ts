import { db } from '@/server/db'
import { hasRole, type Actor } from '@/server/actor'

/** Số việc chờ chính mình xử lý (badge “Cần xử lý”). */
export async function inboxCount(actor: Actor): Promise<number> {
  if (!hasRole(actor, 'MANAGER', 'HR', 'LEADER')) return 0
  const me = actor.employeeId
  const [late, makeup, profile] = await Promise.all([
    me ? db.lateIncident.count({ where: { approverEmployeeId: me, status: 'SUBMITTED' } }) : 0,
    me ? db.makeupRequest.count({ where: { approverEmployeeId: me, status: 'PENDING' } }) : 0,
    hasRole(actor, 'HR') ? db.profileChangeRequest.count({ where: { status: 'PENDING', ...(me ? { employeeId: { not: me } } : {}) } }) : 0,
  ])
  return late + makeup + profile
}
