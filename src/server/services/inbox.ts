import { db } from '@/server/db'
import { hasRole, type Actor } from '@/server/actor'
import { workingDaysBetween } from '@/server/rules/working-days'
import { loadHolidayMap } from './attendance-engine'
import { CHANGE_GROUP_LABEL, MAKEUP_STATUS_LABEL } from '@/lib/constants'
import { dateKeyOfDbDate, fmtDateKey } from '@/lib/time'

export type InboxType = 'late' | 'makeup' | 'profile'
export type InboxItem = {
  key: string
  type: InboxType
  id: string
  employee: { id: string; code: string; fullName: string; unit: string }
  related: string
  summary: string
  submittedAt: Date
  waitingDays: number
}

function where(actor: Actor) {
  const me = actor.employeeId
  return {
    late: me ? { approverEmployeeId: me, status: 'SUBMITTED' as const, employeeId: { not: me } } : null,
    makeup: me ? { approverEmployeeId: me, status: { in: ['PENDING' as const, 'SHORTFALL' as const] }, employeeId: { not: me } } : null,
    profile: hasRole(actor, 'HR') ? { status: 'PENDING' as const, ...(me ? { employeeId: { not: me } } : {}) } : null,
  }
}

/** Số việc chờ chính mình xử lý (badge “Cần xử lý”). */
export async function inboxCount(actor: Actor): Promise<number> {
  const c = await inboxCounts(actor)
  return c.late + c.makeup + c.profile
}

export async function inboxCounts(actor: Actor): Promise<Record<InboxType, number>> {
  if (!hasRole(actor, 'MANAGER', 'HR', 'LEADER')) return { late: 0, makeup: 0, profile: 0 }
  const w = where(actor)
  const [late, makeup, profile] = await Promise.all([
    w.late ? db.lateIncident.count({ where: w.late }) : 0,
    w.makeup ? db.makeupRequest.count({ where: w.makeup }) : 0,
    w.profile ? db.profileChangeRequest.count({ where: w.profile }) : 0,
  ])
  return { late, makeup, profile }
}

const emp = { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } } as const

/** Hộp việc: gộp giải trình, công bù, thay đổi hồ sơ; cũ nhất trước (App Flow 5). */
export async function inboxItems(actor: Actor, type?: InboxType): Promise<InboxItem[]> {
  if (!hasRole(actor, 'MANAGER', 'HR', 'LEADER')) return []
  const w = where(actor)
  const want = (t: InboxType) => !type || type === t
  const [lates, makeups, profiles, holidays] = await Promise.all([
    w.late && want('late')
      ? db.lateIncident.findMany({ where: w.late, select: { id: true, workDate: true, minutesLate: true, employee: emp, explanation: { select: { submittedAt: true, reason: { select: { name: true } } } } } })
      : [],
    w.makeup && want('makeup')
      ? db.makeupRequest.findMany({ where: w.makeup, select: { id: true, status: true, requiredMinutes: true, createdAt: true, updatedAt: true, employee: emp, sessions: { select: { workDate: true }, orderBy: { workDate: 'asc' }, take: 1 } } })
      : [],
    w.profile && want('profile') ? db.profileChangeRequest.findMany({ where: w.profile, select: { id: true, changeGroup: true, createdAt: true, employee: emp } }) : [],
    loadHolidayMap(),
  ])
  const now = new Date()
  const wd = (d: Date) => workingDaysBetween(d, now, [1, 2, 3, 4, 5], holidays)
  const e = (x: { id: string; code: string; fullName: string; orgUnit: { name: string } }) => ({ id: x.id, code: x.code, fullName: x.fullName, unit: x.orgUnit.name })
  const items: InboxItem[] = [
    ...lates.map((r) => {
      const at = r.explanation?.submittedAt ?? now
      return { key: `late:${r.id}`, type: 'late' as const, id: r.id, employee: e(r.employee), related: fmtDateKey(dateKeyOfDbDate(r.workDate)), summary: `${r.explanation?.reason.name ?? ''} · ${r.minutesLate} phút`, submittedAt: at, waitingDays: wd(at) }
    }),
    ...makeups.map((r) => ({
      key: `makeup:${r.id}`,
      type: 'makeup' as const,
      id: r.id,
      employee: e(r.employee),
      related: r.sessions[0] ? fmtDateKey(dateKeyOfDbDate(r.sessions[0].workDate)) : '—',
      summary: `${MAKEUP_STATUS_LABEL[r.status]} · cần bù ${r.requiredMinutes} phút`,
      submittedAt: r.status === 'SHORTFALL' ? r.updatedAt : r.createdAt,
      waitingDays: wd(r.status === 'SHORTFALL' ? r.updatedAt : r.createdAt),
    })),
    ...profiles.map((r) => ({ key: `profile:${r.id}`, type: 'profile' as const, id: r.id, employee: e(r.employee), related: '—', summary: CHANGE_GROUP_LABEL[r.changeGroup], submittedAt: r.createdAt, waitingDays: wd(r.createdAt) })),
  ]
  return items.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime())
}
