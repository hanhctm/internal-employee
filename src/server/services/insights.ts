import { db } from '@/server/db'
import { type Actor, hasRole, loadActor } from '@/server/actor'
import { enqueueEmail } from '@/server/email/outbox'
import { notify, usersWithRole } from '@/server/notify'
import { appUrl } from '@/server/email/transport'
import { reportDueOn } from '@/server/rules/trips'
import { getRulesAt } from './rules'
import { unionReminders } from './memberships'
import { canSeeParty } from './employees'
import { abroadToday } from './trips'
import { addDaysKey, addMonthsKey, dateKeyOfDbDate, dbDate, fmtDateKey, monthRange, todayKey, type DateKey } from '@/lib/time'

const k = dateKeyOfDbDate

export type AttentionRow = { id: string; name: string; detail: string; href: string }
export type AttentionItem = { key: string; label: string; count: number; href: string; tone: 'warning' | 'danger' | 'info'; rows: AttentionRow[] }

/**
 * Danh sách “Cần chú ý” của HR (App Flow 6): CCCD/hộ chiếu sắp hết hạn, báo cáo công tác quá hạn,
 * Đoàn viên đủ tuổi, Đảng viên dự bị > 12 tháng (chỉ với party.view), hồ sơ thiếu trường.
 * Dùng chung cho dashboard và mail daily-hr-digest.
 */
export async function hrAttention(actor: Actor, today: DateKey = todayKey()): Promise<AttentionItem[]> {
  if (!hasRole(actor, 'HR')) return []
  const rules = await getRulesAt(today)
  const cccdLimit = dbDate(addDaysKey(today, rules.identity.cccdExpiryWarnDays))
  const passportLimit = dbDate(addMonthsKey(today, rules.trips.passportMinValidityMonths))
  const [cccd, passports, trips, unions, missing] = await Promise.all([
    db.employeeIdentity.findMany({
      where: { cccdExpiryDate: { not: null, lte: cccdLimit }, employee: { status: 'ACTIVE' } },
      orderBy: { cccdExpiryDate: 'asc' },
      select: { cccdExpiryDate: true, employee: { select: { id: true, fullName: true, code: true } } },
    }),
    db.passport.findMany({
      where: { isCurrent: true, expiresOn: { lte: passportLimit }, employee: { status: 'ACTIVE' } },
      orderBy: { expiresOn: 'asc' },
      select: { expiresOn: true, employee: { select: { id: true, fullName: true, code: true } } },
    }),
    db.overseasTrip.findMany({
      where: { status: 'RETURNED', members: { some: { reportSubmittedAt: null } } },
      select: { id: true, decisionNo: true, returnOn: true, actualReturnOn: true, _count: { select: { members: { where: { reportSubmittedAt: null } } } } },
    }),
    unionReminders(actor, today),
    db.employee.findMany({
      where: { status: 'ACTIVE', OR: [{ identity: { is: null } }, { socialInsuranceNo: null }] },
      orderBy: { code: 'asc' },
      select: { id: true, fullName: true, code: true, identity: { select: { employeeId: true } }, socialInsuranceNo: true },
    }),
  ])
  const expiry = (d: DateKey) => (d < today ? `đã hết hạn ${fmtDateKey(d)}` : `hết hạn ${fmtDateKey(d)}`)
  const overdueTrips = trips
    .map((t) => ({ ...t, due: reportDueOn({ returnOn: k(t.returnOn), actualReturnOn: t.actualReturnOn ? k(t.actualReturnOn) : null }, rules.trips.reportDueDays) }))
    .filter((t) => t.due < today)
  const items: AttentionItem[] = [
    {
      key: 'cccd',
      label: 'CCCD sắp hết hạn',
      count: cccd.length,
      href: '/employees',
      tone: 'warning',
      rows: cccd.map((r) => ({ id: r.employee.id, name: `${r.employee.fullName} (${r.employee.code})`, detail: expiry(k(r.cccdExpiryDate!)), href: `/employees/${r.employee.id}?tab=identity` })),
    },
    {
      key: 'passport',
      label: `Hộ chiếu còn dưới ${rules.trips.passportMinValidityMonths} tháng`,
      count: passports.length,
      href: '/employees',
      tone: 'warning',
      rows: passports.map((r) => ({ id: r.employee.id, name: `${r.employee.fullName} (${r.employee.code})`, detail: expiry(k(r.expiresOn)), href: `/employees/${r.employee.id}?tab=identity` })),
    },
    {
      key: 'trip-report',
      label: 'Báo cáo công tác quá hạn',
      count: overdueTrips.length,
      href: '/trips?tab=unreported',
      tone: 'danger',
      rows: overdueTrips.map((t) => ({ id: t.id, name: `Chuyến ${t.decisionNo}`, detail: `${t._count.members} người chưa nộp · hạn ${fmtDateKey(t.due)}`, href: `/trips/${t.id}` })),
    },
    {
      key: 'youth',
      label: 'Đoàn viên đủ tuổi trưởng thành Đoàn',
      count: unions.youthOverAge.length,
      href: '/unions/DOAN',
      tone: 'info',
      rows: unions.youthOverAge.map((m) => ({ id: m.id, name: `${m.fullName} (${m.code})`, detail: `${m.age} tuổi · ${m.org}`, href: `/employees/${m.id}?tab=unions` })),
    },
  ]
  if (canSeeParty(actor)) {
    items.push({
      key: 'probation',
      label: 'Đảng viên dự bị quá 12 tháng',
      count: unions.probationOverdue.length,
      href: '/unions/DANG',
      tone: 'info',
      rows: unions.probationOverdue.map((m) => ({ id: m.id, name: `${m.fullName} (${m.code})`, detail: `kết nạp ${fmtDateKey(k(m.admittedOn))}`, href: `/employees/${m.id}?tab=unions` })),
    })
  }
  items.push({
    key: 'missing',
    label: 'Hồ sơ thiếu trường',
    count: missing.length,
    href: '/employees?missing=1',
    tone: 'info',
    rows: missing.map((e) => ({
      id: e.id,
      name: `${e.fullName} (${e.code})`,
      detail: [!e.identity ? 'CCCD & địa chỉ' : null, !e.socialInsuranceNo ? 'mã BHXH' : null].filter(Boolean).join(', '),
      href: `/employees/${e.id}`,
    })),
  })
  return items
}

// ───────────── Biểu đồ (Design System 8) ─────────────

export type GradeCounts = { A: number; B: number; C: number }
export type RatingMonth = GradeCounts & { month: string }
export type RatingUnit = GradeCounts & { unitId: string; unit: string }

/** Tỷ lệ A/B/C của tối đa 6 kỳ đã chốt gần nhất (cũ → mới). */
export async function ratingTrend(limit = 6): Promise<RatingMonth[]> {
  const periods = await db.ratingPeriod.findMany({ where: { status: 'CLOSED' }, orderBy: { month: 'desc' }, take: limit, select: { id: true, month: true } })
  if (!periods.length) return []
  const rows = await db.monthlyRating.groupBy({ by: ['periodId', 'grade'], where: { periodId: { in: periods.map((p) => p.id) }, grade: { not: null } }, _count: { _all: true } })
  return periods
    .reverse()
    .map((p) => {
      const c: RatingMonth = { month: k(p.month).slice(0, 7), A: 0, B: 0, C: 0 }
      for (const r of rows) if (r.periodId === p.id && r.grade) c[r.grade] = r._count._all
      return c
    })
}

/** Xếp loại theo bộ phận của kỳ đã chốt gần nhất, sắp theo tỷ lệ C giảm dần. */
export async function ratingByUnit(): Promise<{ month: string; units: RatingUnit[] } | null> {
  const p = await db.ratingPeriod.findFirst({ where: { status: 'CLOSED' }, orderBy: { month: 'desc' }, select: { id: true, month: true } })
  if (!p) return null
  const rows = await db.monthlyRating.groupBy({ by: ['orgUnitId', 'grade'], where: { periodId: p.id, grade: { not: null } }, _count: { _all: true } })
  const units = await db.orgUnit.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.orgUnitId))] } }, select: { id: true, name: true } })
  const map = new Map<string, RatingUnit>(units.map((u) => [u.id, { unitId: u.id, unit: u.name, A: 0, B: 0, C: 0 }]))
  for (const r of rows) if (r.grade) map.get(r.orgUnitId)![r.grade] = r._count._all
  const share = (u: RatingUnit) => u.C / Math.max(1, u.A + u.B + u.C)
  return { month: k(p.month).slice(0, 7), units: [...map.values()].sort((a, b) => share(b) - share(a) || a.unit.localeCompare(b.unit, 'vi')) }
}

/** Số lượt đi trễ (trừ lượt đã hủy) theo tháng, 12 tháng gần nhất tính cả tháng này. */
export async function lateTrend(today: DateKey = todayKey(), months = 12): Promise<{ month: string; count: number }[]> {
  const first = monthRange(addMonthsKey(today, -(months - 1)).slice(0, 7)).from
  const rows = await db.$queryRaw<{ ym: string; n: number }[]>`
    SELECT to_char(work_date, 'YYYY-MM') AS ym, count(*)::int AS n
    FROM late_incidents
    WHERE status <> 'CANCELLED' AND work_date >= ${dbDate(first)}::date AND work_date <= ${dbDate(today)}::date
    GROUP BY 1`
  const by = new Map(rows.map((r) => [r.ym, r.n]))
  return Array.from({ length: months }, (_, i) => {
    const ym = addMonthsKey(first, i).slice(0, 7)
    return { month: ym, count: by.get(ym) ?? 0 }
  })
}

// ───────────── Tổng quan lãnh đạo (App Flow 7) ─────────────

export async function leaderOverview(actor: Actor, today: DateKey = todayKey()) {
  if (!hasRole(actor, 'LEADER', 'HR')) return null
  const { from, to } = monthRange(today.slice(0, 7))
  const party = canSeeParty(actor)
  const [active, joined, left, orgs, warned] = await Promise.all([
    db.employee.count({ where: { status: 'ACTIVE' } }),
    db.employee.count({ where: { hireDate: { gte: dbDate(from), lte: dbDate(to) } } }),
    db.employee.count({ where: { leftOn: { gte: dbDate(from), lte: dbDate(to) } } }),
    db.unionOrganization.findMany({
      where: party ? { isActive: true } : { isActive: true, isParty: false },
      orderBy: { sortOrder: 'asc' },
      select: { code: true, name: true, _count: { select: { memberships: { where: { status: 'ACTIVE', employee: { status: 'ACTIVE' } } } } } },
    }),
    db.lateWarning.findMany({ where: { month: dbDate(from), level: { gte: 2 } }, distinct: ['employeeId'], select: { employeeId: true } }),
  ])
  return { active, joined, left, unions: orgs.map((o) => ({ code: o.code, name: o.name, count: o._count.memberships })), warned: warned.length, month: today.slice(0, 7) }
}

export async function dashboardInsights(actor: Actor) {
  if (!hasRole(actor, 'HR', 'LEADER')) return null
  const [trend, byUnit, late, leader, abroad] = await Promise.all([ratingTrend(), ratingByUnit(), lateTrend(), leaderOverview(actor), abroadToday()])
  return { trend, byUnit, late, leader: leader!, abroad }
}

// ───────────── daily-hr-digest ─────────────

/** Mail tổng hợp 07:00 cho từng HR nếu có mục cần xử lý (Tech Stack 8.2); mỗi người một mail/ngày. */
export async function sendHrDigest(today: DateKey = todayKey()) {
  const hr = await usersWithRole('HR')
  const pending = await db.profileChangeRequest.count({ where: { status: 'PENDING' } })
  let mails = 0
  for (const u of hr) {
    const actor = await loadActor(u.id)
    if (!actor) continue
    const items = (await hrAttention(actor, today)).filter((i) => i.count > 0)
    const lines = [...(pending ? [{ label: 'Yêu cầu thay đổi hồ sơ chờ duyệt', count: pending }] : []), ...items.map((i) => ({ label: i.label, count: i.count }))]
    if (!lines.length) continue
    const total = lines.reduce((s, l) => s + l.count, 0)
    const id = await enqueueEmail({
      template: 'daily-hr-digest',
      to: u.email,
      optional: true,
      dedupeKey: `hr-digest:${today}:${u.id}`,
      data: {
        ho_ten: u.name,
        ngay: fmtDateKey(today),
        tong: total,
        tom_tat: lines.map((l) => `${l.count} ${l.label.charAt(0).toLowerCase()}${l.label.slice(1)}`).join(', '),
        chi_tiet: lines.map((l) => `${l.label}|${l.count}`).join('\n'),
        link: appUrl('/dashboard'),
      },
    })
    if (id) {
      mails++
      await notify([u.id], { type: 'hr.digest', title: `Hôm nay có ${total} mục cần chú ý`, link: '/dashboard' })
    }
  }
  return mails
}
