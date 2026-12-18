import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { assertRole, employeeReadWhere, hasPermission, hasRole, type Actor } from '@/server/actor'
import { orgUnitOptions } from './employees'
import { canReadOrg } from './memberships'
import { awardTypes } from './awards'
import { dateKeyOfDbDate, dbDate, monthRange } from '@/lib/time'

/**
 * Báo cáo M8 (PRD FR-8.2) chưa có service riêng: thống kê đi trễ & giải trình, công bù.
 * HR/LEADER: toàn đơn vị; MANAGER: trong phạm vi đơn vị mình quản lý. Mọi lần xuất ghi audit.
 */
async function unitWhere(unitId?: string) {
  if (!unitId || !/^[0-9a-f-]{36}$/.test(unitId)) return {}
  const u = await db.orgUnit.findUnique({ where: { id: unitId }, select: { path: true } })
  return u ? { orgUnit: { path: { startsWith: u.path } } } : {}
}

export async function lateExportRows(actor: Actor, f: { month: string; unitId?: string }) {
  assertRole(actor, 'HR', 'LEADER', 'MANAGER')
  const { from, to } = monthRange(f.month)
  const rows = await db.lateIncident.findMany({
    where: { workDate: { gte: dbDate(from), lte: dbDate(to) }, employee: { AND: [employeeReadWhere(actor), await unitWhere(f.unitId)] } },
    orderBy: [{ employee: { orgUnit: { path: 'asc' } } }, { employee: { code: 'asc' } }, { workDate: 'asc' }],
    select: {
      workDate: true,
      shiftStartAt: true,
      firstInAt: true,
      minutesLate: true,
      status: true,
      employee: { select: { code: true, fullName: true, orgUnit: { select: { name: true } } } },
      approver: { select: { fullName: true } },
      explanation: { select: { content: true, submittedAt: true, decision: true, decisionNote: true, decidedAt: true, reason: { select: { name: true } } } },
    },
  })
  // Sheet tổng hợp theo người
  const byEmp = new Map<string, { code: string; fullName: string; unit: string; count: number; minutes: number; accepted: number; rejected: number; expired: number; pending: number; cancelled: number; madeUp: number }>()
  for (const r of rows) {
    const k = r.employee.code
    const s = byEmp.get(k) ?? { code: k, fullName: r.employee.fullName, unit: r.employee.orgUnit.name, count: 0, minutes: 0, accepted: 0, rejected: 0, expired: 0, pending: 0, cancelled: 0, madeUp: 0 }
    if (r.status === 'CANCELLED') s.cancelled++
    else {
      s.count++
      s.minutes += r.minutesLate
    }
    if (r.status === 'ACCEPTED') s.accepted++
    if (r.status === 'REJECTED') s.rejected++
    if (r.status === 'EXPIRED') s.expired++
    if (r.status === 'PENDING' || r.status === 'SUBMITTED' || r.status === 'MAKEUP_PENDING') s.pending++
    if (r.status === 'MADE_UP') s.madeUp++
    byEmp.set(k, s)
  }
  await audit(actor, 'export.late', { type: 'report', id: f.month }, { after: { rows: rows.length } })
  return { rows: rows.map((r) => ({ ...r, workDateKey: dateKeyOfDbDate(r.workDate) })), summary: [...byEmp.values()] }
}

export async function makeupExportRows(actor: Actor, f: { month: string; unitId?: string }) {
  assertRole(actor, 'HR', 'LEADER', 'MANAGER')
  const { from, to } = monthRange(f.month)
  const start = new Date(`${from}T00:00:00+07:00`)
  const end = new Date(`${to}T23:59:59+07:00`)
  const rows = await db.makeupRequest.findMany({
    where: {
      employee: { AND: [employeeReadWhere(actor), await unitWhere(f.unitId)] },
      OR: [{ createdAt: { gte: start, lte: end } }, { sessions: { some: { workDate: { gte: dbDate(from), lte: dbDate(to) } } } }],
    },
    orderBy: [{ employee: { code: 'asc' } }, { createdAt: 'asc' }],
    select: {
      status: true,
      requiredMinutes: true,
      plannedMinutes: true,
      workDescription: true,
      decisionNote: true,
      decidedAt: true,
      createdAt: true,
      employee: { select: { code: true, fullName: true, orgUnit: { select: { name: true } } } },
      approver: { select: { fullName: true } },
      targets: { select: { targetDate: true, minutes: true } },
      sessions: { orderBy: { workDate: 'asc' }, select: { workDate: true, startAt: true, endAt: true, plannedMinutes: true, actualMinutes: true } },
    },
  })
  await audit(actor, 'export.makeup', { type: 'report', id: f.month }, { after: { rows: rows.length } })
  return rows.map((r) => ({
    ...r,
    actualMinutes: r.sessions.reduce((s, x) => s + (x.actualMinutes ?? 0), 0),
    targetDates: r.targets.map((t) => dateKeyOfDbDate(t.targetDate)),
    sessionDates: r.sessions.map((s) => dateKeyOfDbDate(s.workDate)),
  }))
}

/** Dữ liệu cho các ô chọn của /reports. */
export async function reportOptions(actor: Actor) {
  assertRole(actor, 'HR', 'LEADER')
  const [units, orgs, types, periods] = await Promise.all([
    orgUnitOptions(),
    db.unionOrganization.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, code: true, name: true, isParty: true } }),
    awardTypes(),
    db.ratingPeriod.findMany({ orderBy: { month: 'desc' }, take: 24, select: { month: true, status: true } }),
  ])
  return {
    units,
    orgs: orgs.filter((o) => canReadOrg(actor, o)),
    types,
    periods: periods.map((p) => ({ month: dateKeyOfDbDate(p.month).slice(0, 7), closed: p.status === 'CLOSED' })),
    pii: hasRole(actor, 'HR') && hasPermission(actor, 'PII_VIEW'),
  }
}
