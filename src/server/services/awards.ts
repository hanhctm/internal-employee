import ExcelJS from 'exceljs'
import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasRole, scopeEmployeeWhere, type Actor } from '@/server/actor'
import { notifyEmployees } from '@/server/notify'
import * as storage from '@/server/storage'
import { checkEligibility, type EligibilityRule } from '@/server/rules/awards'
import type { AwardDecisionInput, AwardUpdateInput } from '@/lib/schemas/award'
import { loadEmployeeAccess } from './employees'
import { assertOwnUpload } from './files'
import { dateKeyOfDbDate, dbDate } from '@/lib/time'

/**
 * M4 — Thi đua khen thưởng (PRD 5.5, Backend Schema 2.6 + 6.11, App Flow 6 “Thi đua khen thưởng”).
 * Một quyết định ghi cho nhiều người; mỗi người tối đa một bản ghi cùng danh hiệu trong cùng đợt (chỉ mục duy nhất).
 */

const k = dateKeyOfDbDate

export function periodLabel(year: number, half: number | null | undefined) {
  return half === 1 ? `6 tháng đầu năm ${year}` : half === 2 ? `6 tháng cuối năm ${year}` : `Năm ${year}`
}

export async function awardTypes(opts: { activeOnly?: boolean } = {}) {
  const rows = await db.awardType.findMany({ where: opts.activeOnly === false ? {} : { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { requires: { select: { id: true, name: true } } } })
  return rows.map((t) => ({ id: t.id, code: t.code, name: t.name, cycle: t.cycle, target: t.target, requires: t.requires, hasRule: t.eligibilityRule != null }))
}

/** Đợt hợp lệ theo chu kỳ: 6 tháng → bắt buộc chọn nửa năm; năm / đột xuất → không có nửa năm. */
function normalizeHalf(cycle: string, half: number | null | undefined) {
  if (cycle === 'HALF_YEAR') {
    if (half !== 1 && half !== 2) throw new BusinessError('Danh hiệu 6 tháng cần chọn đợt (6 tháng đầu/cuối năm).', { periodHalf: 'Chọn đợt.' })
    return half
  }
  return null
}

// ───────────── Đọc ─────────────

export type AwardFilter = { typeId?: string; year?: number; unit?: string; q?: string; page: number }

async function awardWhere(actor: Actor, f: Omit<AwardFilter, 'page'>) {
  const and: object[] = []
  if (!hasRole(actor, 'HR', 'LEADER')) and.push({ employee: scopeEmployeeWhere(actor) })
  if (f.typeId) and.push({ awardTypeId: f.typeId })
  if (f.year) and.push({ periodYear: f.year })
  if (f.unit) {
    const u = await db.orgUnit.findUnique({ where: { id: f.unit }, select: { path: true } })
    if (u) and.push({ employee: { orgUnit: { path: { startsWith: u.path } } } })
  }
  if (f.q) and.push({ OR: [{ decisionNo: { contains: f.q, mode: 'insensitive' } }, { employee: { fullName: { contains: f.q, mode: 'insensitive' } } }, { employee: { code: { contains: f.q, mode: 'insensitive' } } }] })
  return { AND: and }
}

const awardSelect = {
  id: true,
  periodYear: true,
  periodHalf: true,
  decisionNo: true,
  decisionDate: true,
  awardLevel: true,
  amount: true,
  note: true,
  decisionFileId: true,
  awardType: { select: { id: true, code: true, name: true } },
  employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } },
} as const

export async function listAwards(actor: Actor, f: AwardFilter) {
  if (!hasRole(actor, 'HR', 'LEADER')) throw new ForbiddenError()
  const where = await awardWhere(actor, f)
  const pageSize = 50
  const [total, rows, sum] = await Promise.all([
    db.award.count({ where }),
    db.award.findMany({ where, orderBy: [{ decisionDate: 'desc' }, { employee: { fullName: 'asc' } }], skip: (f.page - 1) * pageSize, take: pageSize, select: awardSelect }),
    db.award.aggregate({ where, _sum: { amount: true } }),
  ])
  return {
    total,
    page: f.page,
    pageSize,
    totalAmount: Number(sum._sum.amount ?? 0),
    rows: rows.map((a) => ({ ...a, amount: a.amount == null ? null : Number(a.amount), decisionDate: k(a.decisionDate), period: periodLabel(a.periodYear, a.periodHalf) })),
  }
}

export async function awardExportRows(actor: Actor, f: Omit<AwardFilter, 'page'>) {
  if (!hasRole(actor, 'HR', 'LEADER')) throw new ForbiddenError()
  const rows = await db.award.findMany({ where: await awardWhere(actor, f), orderBy: [{ decisionDate: 'desc' }, { employee: { code: 'asc' } }], select: awardSelect })
  return rows.map((a) => ({ ...a, amount: a.amount == null ? null : Number(a.amount), period: periodLabel(a.periodYear, a.periodHalf) }))
}

/** Tab Thành tích trong hồ sơ (FR-4.6). */
export async function employeeAwards(actor: Actor, employeeId: string) {
  if (actor.employeeId !== employeeId) await loadEmployeeAccess(actor, employeeId)
  const rows = await db.award.findMany({ where: { employeeId }, orderBy: [{ periodYear: 'desc' }, { decisionDate: 'desc' }], select: awardSelect })
  return rows.map((a) => ({ id: a.id, type: a.awardType.name, period: periodLabel(a.periodYear, a.periodHalf), decisionNo: a.decisionNo, decisionDate: k(a.decisionDate), awardLevel: a.awardLevel, amount: a.amount == null ? null : Number(a.amount), note: a.note, decisionFileId: a.decisionFileId }))
}

// ───────────── Ghi (HR) ─────────────

/** Nhập một quyết định cho nhiều người (FR-4.2, 4.3). Người đã có danh hiệu này trong đợt → báo trùng, không ghi gì. */
export async function createAwardDecision(actor: Actor, input: AwardDecisionInput) {
  assertRole(actor, 'HR')
  const type = await db.awardType.findUnique({ where: { id: input.awardTypeId } })
  if (!type || !type.isActive) throw new BusinessError('Danh hiệu không hợp lệ.', { awardTypeId: 'Chọn danh hiệu.' })
  const half = normalizeHalf(type.cycle, input.periodHalf)
  if (input.decisionFileId) await assertOwnUpload(actor, input.decisionFileId, 'decision')
  const ids = [...new Set(input.employeeIds)]
  const emps = await db.employee.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, code: true } })
  if (emps.length !== ids.length) throw new BusinessError('Có nhân viên không tồn tại.', { employeeIds: 'Chọn lại danh sách.' })
  const dup = await db.award.findMany({ where: { awardTypeId: type.id, periodYear: input.periodYear, periodHalf: half, employeeId: { in: ids } }, select: { employee: { select: { code: true, fullName: true } }, decisionNo: true } })
  if (dup.length)
    throw new BusinessError(
      `${dup.length} người đã có danh hiệu ${type.name} trong ${periodLabel(input.periodYear, half).toLowerCase()}: ${dup
        .slice(0, 5)
        .map((d) => `${d.employee.fullName} (${d.employee.code}, QĐ ${d.decisionNo})`)
        .join('; ')}${dup.length > 5 ? '…' : ''}`,
      { employeeIds: 'Bỏ người đã có danh hiệu trong đợt.' },
    )
  const data = ids.map((employeeId) => ({
    employeeId,
    awardTypeId: type.id,
    periodYear: input.periodYear,
    periodHalf: half,
    decisionNo: input.decisionNo,
    decisionDate: dbDate(input.decisionDate),
    awardLevel: input.awardLevel ?? null,
    amount: input.amount ?? null,
    decisionFileId: input.decisionFileId ?? null,
    note: input.note ?? null,
    createdBy: actor.userId,
  }))
  await db.$transaction(async (tx) => {
    await tx.award.createMany({ data })
    await audit(actor, 'award.create', { type: 'award_type', id: type.id }, { after: { decisionNo: input.decisionNo, period: periodLabel(input.periodYear, half), employees: ids.length }, tx })
  })
  await notifyEmployees(ids, { type: 'award.created', title: `Bạn được ghi nhận danh hiệu ${type.name} — ${periodLabel(input.periodYear, half)}`, link: '/me/profile?tab=awards' })
  return { count: ids.length, typeName: type.name }
}

export async function updateAward(actor: Actor, input: AwardUpdateInput) {
  assertRole(actor, 'HR')
  const a = await db.award.findUnique({ where: { id: input.id } })
  if (!a) throw new NotFoundError()
  if (input.decisionFileId && input.decisionFileId !== a.decisionFileId) await assertOwnUpload(actor, input.decisionFileId, 'decision')
  const after = { decisionNo: input.decisionNo, decisionDate: dbDate(input.decisionDate), awardLevel: input.awardLevel ?? null, amount: input.amount ?? null, decisionFileId: input.decisionFileId ?? null, note: input.note ?? null }
  await db.$transaction(async (tx) => {
    await tx.award.update({ where: { id: a.id }, data: after })
    await audit(actor, 'award.update', { type: 'award', id: a.id }, { before: { decisionNo: a.decisionNo, decisionDate: k(a.decisionDate), amount: a.amount == null ? null : Number(a.amount), awardLevel: a.awardLevel, note: a.note }, after: { ...input, decisionFileId: undefined }, tx })
  })
}

export async function deleteAward(actor: Actor, id: string) {
  assertRole(actor, 'HR')
  const a = await db.award.findUnique({ where: { id }, include: { awardType: { select: { name: true } }, employee: { select: { fullName: true } } } })
  if (!a) throw new NotFoundError()
  await db.$transaction(async (tx) => {
    await tx.award.delete({ where: { id } })
    await audit(actor, 'award.delete', { type: 'award', id }, { before: { employeeId: a.employeeId, type: a.awardType.name, period: periodLabel(a.periodYear, a.periodHalf), decisionNo: a.decisionNo }, tx })
  })
  return { name: a.employee.fullName }
}

// ───────────── Chọn người: dán mã / từ Excel ─────────────

/** Dán danh sách mã NV (cách nhau bởi xuống dòng, dấu phẩy, khoảng trắng) → nhân viên + mã không tìm thấy. */
export async function resolveEmployeeCodes(actor: Actor, text: string) {
  assertRole(actor, 'HR')
  const codes = [...new Set(text.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter(Boolean))].slice(0, 2000)
  return resolveCodes(codes)
}

async function resolveCodes(codes: string[]) {
  const emps = await db.employee.findMany({ where: { code: { in: codes } }, select: { id: true, code: true, fullName: true, status: true, orgUnit: { select: { name: true } } } })
  const found = new Set(emps.map((e) => e.code))
  return {
    employees: emps.map((e) => ({ id: e.id, code: e.code, fullName: e.fullName, unit: e.orgUnit.name, left: e.status !== 'ACTIVE' })),
    unknown: codes.filter((c) => !found.has(c)),
  }
}

/** Đọc mã NV từ file Excel: cột có tiêu đề chứa “Mã NV” (không có thì cột A). */
export async function codesFromExcel(actor: Actor, fileId: string) {
  assertRole(actor, 'HR')
  await assertOwnUpload(actor, fileId, 'import')
  const f = await db.file.findUniqueOrThrow({ where: { id: fileId }, select: { storageKey: true } })
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load((await storage.getBuffer(f.storageKey)) as unknown as ArrayBuffer)
  } catch {
    throw new BusinessError('Không đọc được file Excel (.xlsx).')
  }
  const ws = wb.worksheets[0]
  if (!ws) throw new BusinessError('File không có trang tính nào.')
  let col = 1
  let headerRow = 0
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !headerRow; r++) {
    ws.getRow(r).eachCell((cell, c) => {
      if (!headerRow && /mã\s*nv|ma\s*nv|mã nhân viên/i.test(String(cell.text))) {
        col = c
        headerRow = r
      }
    })
  }
  const codes: string[] = []
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const v = ws.getRow(r).getCell(col).text.trim().toUpperCase()
    if (v) codes.push(v)
  }
  if (!codes.length) throw new BusinessError('Không thấy mã nhân viên nào trong file (cột “Mã NV” hoặc cột A).')
  return resolveCodes([...new Set(codes)].slice(0, 2000))
}

// ───────────── Gợi ý đủ điều kiện ─────────────

/**
 * Gợi ý đủ điều kiện xét (FR-4.5, Backend Schema 6.11): đếm xếp loại các kỳ đã chốt trong cửa sổ;
 * danh hiệu có điều kiện tiên quyết (CSTĐ ← LĐTT) kiểm tra đã có trong cùng năm. HR quyết định cuối cùng.
 */
export async function eligibility(actor: Actor, input: { awardTypeId: string; year: number }) {
  assertRole(actor, 'HR')
  const type = await db.awardType.findUnique({ where: { id: input.awardTypeId }, include: { requires: { select: { id: true, name: true } } } })
  if (!type) throw new NotFoundError()
  const rule = type.eligibilityRule as EligibilityRule | null
  const base = { type: { id: type.id, name: type.name, cycle: type.cycle, requires: type.requires?.name ?? null }, year: input.year, rule }
  if (!rule) return { ...base, configured: false as const, rows: [] }
  const lastMonth = rule.window === 'HALF_YEAR_1' ? 6 : 12
  const from = dbDate(`${input.year}-01-01`)
  const to = dbDate(`${input.year}-${String(lastMonth).padStart(2, '0')}-01`)
  const half = type.cycle === 'HALF_YEAR' ? 1 : null
  const [emps, ratings, required, existing] = await Promise.all([
    db.employee.findMany({ where: { status: 'ACTIVE' }, orderBy: [{ orgUnit: { path: 'asc' } }, { code: 'asc' }], select: { id: true, code: true, fullName: true, hireDate: true, orgUnit: { select: { name: true } } } }),
    db.monthlyRating.findMany({ where: { period: { status: 'CLOSED', month: { gte: from, lte: to } }, grade: { not: null } }, select: { employeeId: true, grade: true, period: { select: { month: true } } } }),
    type.requires ? db.award.findMany({ where: { awardTypeId: type.requires.id, periodYear: input.year }, select: { employeeId: true } }) : Promise.resolve([]),
    db.award.findMany({ where: { awardTypeId: type.id, periodYear: input.year, periodHalf: half }, select: { employeeId: true, decisionNo: true } }),
  ])
  const byEmp = new Map<string, Map<string, 'A' | 'B' | 'C'>>()
  for (const r of ratings) {
    if (!byEmp.has(r.employeeId)) byEmp.set(r.employeeId, new Map())
    byEmp.get(r.employeeId)!.set(k(r.period.month).slice(0, 7), r.grade!)
  }
  const hasReq = new Set(required.map((r) => r.employeeId))
  const already = new Map(existing.map((e) => [e.employeeId, e.decisionNo]))
  const rows = emps.map((e) => {
    const res = checkEligibility({ rule, year: input.year, ratings: byEmp.get(e.id) ?? new Map(), requiresName: type.requires?.name, hasRequiredAward: hasReq.has(e.id) })!
    return { employee: { id: e.id, code: e.code, fullName: e.fullName, unit: e.orgUnit.name }, ...res, awardedDecision: already.get(e.id) ?? null }
  })
  return { ...base, configured: true as const, months: lastMonth, hasRatings: ratings.length > 0, rows }
}
