import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, NotFoundError, assertRole, type Actor } from '@/server/actor'
import * as storage from '@/server/storage'
import { DEFAULT_MAPPING, mappingConfigSchema, parseAttendanceFile, type MappingConfig, type PunchRow } from '@/server/excel/attendance'
import { notifyNewIncidents, lateStatusChanged } from './late'
import { recomputeAttendance } from './attendance-engine'
import { reconcileMakeupForImport } from './makeup'
import { getRulesAt } from './rules'
import type { AttendanceImportInput } from '@/lib/schemas/attendance'
import { dateKeyOf, dateKeyOfDbDate, dbDate, todayKey, type DateKey } from '@/lib/time'

export type ImportStats = {
  rows: number
  punches: number
  inserted: number
  duplicates: number
  errors: number
  errorRows?: { row: number; code: string; message: string }[]
  unmatchedCodes: string[]
  unmatchedRows: number
  employees: number
  days: number
  beforeTrackingStart: number
  newLateIncidents: number
  cancelledIncidents: number
  emailsQueued: number
  makeupReconciled: number
  warnings: string[]
}

async function loadFile(actor: Actor | null, fileId: string) {
  const f = await db.file.findUnique({ where: { id: fileId } })
  if (!f || f.category !== 'import' || (actor && f.uploadedBy !== actor.userId)) throw new NotFoundError('Không tìm thấy file đã tải lên.')
  const kind = f.mimeType.includes('spreadsheet') ? 'xlsx' : f.mimeType.includes('csv') || f.originalName.toLowerCase().endsWith('.csv') ? 'csv' : null
  if (!kind) throw new BusinessError('File chấm công phải là .xlsx hoặc .csv.')
  return { buf: await storage.getBuffer(f.storageKey), kind: kind as 'xlsx' | 'csv', name: f.originalName }
}

export async function listMappings() {
  const rows = await db.attendanceMapping.findMany({ orderBy: { name: 'asc' } })
  return rows.map((m) => ({ id: m.id, name: m.name, config: mappingConfigSchema.parse(m.config) }))
}

async function configOf(input: Pick<AttendanceImportInput, 'mappingId' | 'mapping'>): Promise<MappingConfig> {
  if (input.mapping) return mappingConfigSchema.parse(input.mapping)
  if (input.mappingId) {
    const m = await db.attendanceMapping.findUnique({ where: { id: input.mappingId } })
    if (!m) throw new BusinessError('Mẫu ánh xạ không tồn tại.')
    return mappingConfigSchema.parse(m.config)
  }
  return DEFAULT_MAPPING
}

/** Mã chấm công → nhân viên (ưu tiên attendance_code, sau đó mã NV). */
async function codeMap(codes: string[]) {
  const uniq = [...new Set(codes)]
  const rows = await db.employee.findMany({
    where: { OR: [{ attendanceCode: { in: uniq } }, { code: { in: uniq } }] },
    select: { id: true, code: true, attendanceCode: true, fullName: true },
  })
  const m = new Map<string, { id: string; code: string; fullName: string }>()
  for (const r of rows) if (r.attendanceCode) m.set(r.attendanceCode, r)
  for (const r of rows) if (!m.has(r.code)) m.set(r.code, r)
  return m
}

/** Bước xem trước: 20 dòng đầu, lỗi theo dòng, mã không khớp, số dòng trước ngày bắt đầu tính trễ. */
export async function previewAttendanceImport(actor: Actor, input: Pick<AttendanceImportInput, 'fileId' | 'mappingId' | 'mapping'>) {
  assertRole(actor, 'HR')
  const file = await loadFile(actor, input.fileId)
  const cfg = await configOf(input)
  const parsed = await parseAttendanceFile(file.buf, file.kind, cfg, { headRows: 20, maxErrors: 200 })
  const map = await codeMap(parsed.punches.map((p) => p.code))
  const unmatched = new Map<string, number>()
  for (const p of parsed.punches) if (!map.has(p.code)) unmatched.set(p.code, (unmatched.get(p.code) ?? 0) + 1)
  const rules = await getRulesAt()
  const beforeTracking = parsed.punches.filter((p) => p.date < rules.lateTrackingStartDate).length
  return {
    fileName: file.name,
    rows: parsed.rows,
    punches: parsed.punches.length,
    dateFrom: parsed.dateFrom,
    dateTo: parsed.dateTo,
    head: parsed.head.map((h) => ({ ...h, employee: map.get(h.code)?.fullName ?? null })),
    errors: parsed.errors.slice(0, 50),
    errorCount: parsed.errors.length,
    unmatched: [...unmatched.entries()].map(([code, rows]) => ({ code, rows })).slice(0, 100),
    beforeTracking,
    lateTrackingStartDate: rules.lateTrackingStartDate,
  }
}

/** Xác nhận nhập: lưu mẫu ánh xạ (nếu đặt tên), tạo lô QUEUED và đẩy job xử lý. */
export async function createAttendanceImport(actor: Actor, input: AttendanceImportInput) {
  assertRole(actor, 'HR')
  await loadFile(actor, input.fileId)
  const cfg = await configOf(input)
  let mappingId = input.mapping ? null : (input.mappingId ?? null)
  if (input.mapping && input.saveAs) {
    const m = await db.attendanceMapping.upsert({ where: { name: input.saveAs }, create: { name: input.saveAs, config: cfg }, update: { config: cfg } })
    mappingId = m.id
  }
  const imp = await db.attendanceImport.create({
    data: { fileId: input.fileId, mappingId, source: 'FILE', createdBy: actor.userId, stats: input.mapping && !mappingId ? { mapping: cfg } : undefined },
  })
  await audit(actor, 'attendance.import', { type: 'attendance_import', id: imp.id }, { after: { fileId: input.fileId, mappingId } })
  await enqueueImport(imp.id)
  return { id: imp.id }
}

export async function enqueueImport(importId: string) {
  const { sendJob, QUEUES } = await import('@/server/jobs')
  await sendJob(QUEUES.processAttendanceImport, { importId }, { singletonKey: importId })
}

/** Gán mã chấm công cho nhân viên (từ danh sách mã chưa khớp). */
export async function assignAttendanceCode(actor: Actor, input: { employeeId: string; attendanceCode: string }) {
  assertRole(actor, 'HR')
  const taken = await db.employee.findFirst({ where: { attendanceCode: input.attendanceCode, id: { not: input.employeeId } }, select: { fullName: true } })
  if (taken) throw new BusinessError(`Mã chấm công ${input.attendanceCode} đã gán cho ${taken.fullName}.`, { attendanceCode: 'Mã đã được gán.' })
  const before = await db.employee.findUnique({ where: { id: input.employeeId }, select: { attendanceCode: true } })
  if (!before) throw new NotFoundError()
  await db.employee.update({ where: { id: input.employeeId }, data: { attendanceCode: input.attendanceCode } })
  await audit(actor, 'employee.update', { type: 'employee', id: input.employeeId }, { before: { attendanceCode: before.attendanceCode }, after: { attendanceCode: input.attendanceCode } })
}

/**
 * Job process-attendance-import (Backend Schema 6.4): đọc file → ghi punch (bỏ trùng) →
 * tính ngày công theo lô 500 nhân viên → tạo lượt trễ → mail giải trình. Idempotent.
 */
export async function processAttendanceImport(importId: string): Promise<ImportStats & { dateFrom?: DateKey; dateTo?: DateKey }> {
  const imp = await db.attendanceImport.findUnique({ where: { id: importId } })
  if (!imp) throw new Error(`Không có lô ${importId}`)
  if (imp.status === 'DONE') return imp.stats as ImportStats
  await db.attendanceImport.update({ where: { id: importId }, data: { status: 'PROCESSING', error: null } })
  try {
    const stats = await runImport(imp)
    await db.attendanceImport.update({
      where: { id: importId },
      data: {
        status: 'DONE',
        finishedAt: new Date(),
        stats,
        dateFrom: imp.dateFrom ?? (stats.dateFrom ? dbDate(stats.dateFrom) : null),
        dateTo: imp.dateTo ?? (stats.dateTo ? dbDate(stats.dateTo) : null),
      },
    })
    return stats
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    await db.attendanceImport.update({ where: { id: importId }, data: { status: 'FAILED', error: msg.slice(0, 1000), finishedAt: new Date() } })
    throw e
  }
}

async function runImport(imp: { id: string; fileId: string | null; mappingId: string | null; dateFrom: Date | null; dateTo: Date | null; stats: unknown }) {
  const stats: ImportStats & { dateFrom?: DateKey; dateTo?: DateKey } = {
    rows: 0,
    punches: 0,
    inserted: 0,
    duplicates: 0,
    errors: 0,
    unmatchedCodes: [],
    unmatchedRows: 0,
    employees: 0,
    days: 0,
    beforeTrackingStart: 0,
    newLateIncidents: 0,
    cancelledIncidents: 0,
    emailsQueued: 0,
    makeupReconciled: 0,
    warnings: [],
  }
  const targets = new Map<string, { from: DateKey; to: DateKey }>()
  const widen = (employeeId: string, from: DateKey, to: DateKey) => {
    const t = targets.get(employeeId)
    if (!t) targets.set(employeeId, { from, to })
    else {
      if (from < t.from) t.from = from
      if (to > t.to) t.to = to
    }
  }

  if (imp.fileId) {
    const file = await loadFile(null, imp.fileId)
    const saved = (imp.stats as { mapping?: MappingConfig } | null)?.mapping
    const cfg = saved ? mappingConfigSchema.parse(saved) : await configOf({ mappingId: imp.mappingId })
    const parsed = await parseAttendanceFile(file.buf, file.kind, cfg, { headRows: 0, maxErrors: 5000 })
    stats.rows = parsed.rows
    stats.punches = parsed.punches.length
    stats.errors = parsed.errors.length
    stats.errorRows = parsed.errors.slice(0, 200)
    if (parsed.dateFrom) stats.dateFrom = parsed.dateFrom
    if (parsed.dateTo) stats.dateTo = parsed.dateTo
    const map = await codeMap(parsed.punches.map((p) => p.code))
    const unmatched = new Set<string>()
    const matched: (PunchRow & { employeeId: string })[] = []
    for (const p of parsed.punches) {
      const e = map.get(p.code)
      if (!e) {
        unmatched.add(p.code)
        stats.unmatchedRows++
      } else matched.push({ ...p, employeeId: e.id })
    }
    stats.unmatchedCodes = [...unmatched].slice(0, 500)
    // Ghi punch theo lô, bỏ trùng bằng UNIQUE (employee_id, punched_at)
    for (let i = 0; i < matched.length; i += 5000) {
      const chunk = matched.slice(i, i + 5000)
      const rows = await db.$queryRaw<{ employee_id: string; punched_at: Date }[]>`
        INSERT INTO attendance_punches (employee_id, punched_at, import_id)
        SELECT e::uuid, p, ${imp.id}::uuid FROM unnest(${chunk.map((c) => c.employeeId)}::text[], ${chunk.map((c) => c.punchedAt)}::timestamptz[]) AS x(e, p)
        ON CONFLICT (employee_id, punched_at) DO NOTHING
        RETURNING employee_id, punched_at`
      stats.inserted += rows.length
    }
    stats.duplicates = matched.length - stats.inserted
    // Tính lại cho mọi nhân viên có trong file trong toàn khoảng ngày của file (để ghi cả ngày vắng)
    if (parsed.dateFrom && parsed.dateTo) for (const p of matched) widen(p.employeeId, parsed.dateFrom, parsed.dateTo)
    const rules = await getRulesAt()
    stats.beforeTrackingStart = parsed.punches.filter((p) => p.date < rules.lateTrackingStartDate).length
  } else {
    // Lô không có file (dữ liệu đã ghi sẵn, vd. seed hoặc API): tính lại theo punch của lô
    const rows = await db.$queryRaw<{ employee_id: string; d_from: Date; d_to: Date; n: bigint }[]>`
      SELECT employee_id, min(punched_at) AS d_from, max(punched_at) AS d_to, count(*) AS n FROM attendance_punches WHERE import_id = ${imp.id}::uuid GROUP BY employee_id`
    const from = imp.dateFrom ? dateKeyOfDbDate(imp.dateFrom) : null
    const to = imp.dateTo ? dateKeyOfDbDate(imp.dateTo) : null
    for (const r of rows) {
      widen(r.employee_id, from ?? dateKeyOf(r.d_from), to ?? dateKeyOf(r.d_to))
      stats.punches += Number(r.n)
    }
    stats.rows = stats.punches
    stats.inserted = stats.punches
    if (from) stats.dateFrom = from
    if (to) stats.dateTo = to
  }

  // Không tính ngày tương lai (chưa có dữ liệu → sẽ bị coi là vắng)
  const today = todayKey()
  const list = [...targets.entries()]
    .map(([employeeId, t]) => ({ employeeId, from: t.from, to: t.to > today ? today : t.to }))
    .filter((t) => t.from <= t.to)
  stats.employees = list.length
  const res = await recomputeAttendance(list, { importId: imp.id, cancelMode: 'pending' })
  stats.days = res.days
  stats.newLateIncidents = res.newIncidentIds.length
  stats.cancelledIncidents = res.cancelledIncidentIds.length
  stats.warnings = res.warnings.slice(0, 100)
  stats.emailsQueued = await notifyNewIncidents(res.newIncidentIds)
  if (list.length) {
    const from = list.reduce((m, t) => (t.from < m ? t.from : m), list[0]!.from)
    const to = list.reduce((m, t) => (t.to > m ? t.to : m), list[0]!.to)
    stats.makeupReconciled = await reconcileMakeupForImport(list.map((t) => t.employeeId), from, to)
  }
  if (res.cancelledIncidentIds.length) {
    const c = await db.lateIncident.findMany({ where: { id: { in: res.cancelledIncidentIds } }, select: { employeeId: true, workDate: true } })
    await lateStatusChanged(c.map((x) => ({ employeeId: x.employeeId, workDate: dateKeyOfDbDate(x.workDate) })))
  }
  return stats
}

export async function listImports(actor: Actor, page: number) {
  assertRole(actor, 'HR')
  const pageSize = 20
  const [total, rows] = await Promise.all([
    db.attendanceImport.count(),
    db.attendanceImport.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: { file: { select: { originalName: true } } } }),
  ])
  const users = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdBy))] } }, select: { id: true, name: true } })
  const names = new Map(users.map((u) => [u.id, u.name]))
  return { total, page, pageSize, rows: rows.map((r) => ({ ...r, stats: r.stats as Partial<ImportStats> | null, createdByName: names.get(r.createdBy) ?? '—' })) }
}

export async function getImport(actor: Actor, id: string) {
  assertRole(actor, 'HR')
  const r = await db.attendanceImport.findUnique({ where: { id }, include: { file: { select: { originalName: true } }, mapping: { select: { name: true } } } })
  if (!r) throw new NotFoundError('Không tìm thấy lô nhập.')
  const by = await db.user.findUnique({ where: { id: r.createdBy }, select: { name: true } })
  return {
    id: r.id,
    status: r.status,
    error: r.error,
    createdAt: r.createdAt,
    finishedAt: r.finishedAt,
    dateFrom: r.dateFrom ? dateKeyOfDbDate(r.dateFrom) : null,
    dateTo: r.dateTo ? dateKeyOfDbDate(r.dateTo) : null,
    fileName: r.file?.originalName ?? null,
    mappingName: r.mapping?.name ?? null,
    createdByName: by?.name ?? '—',
    stats: r.stats as (Partial<ImportStats> & { mapping?: unknown }) | null,
  }
}

/** Lần nhập xong gần nhất (ghi chú “Dữ liệu cập nhật đến ngày…”). */
export async function lastImportInfo() {
  const r = await db.attendanceImport.findFirst({ where: { status: 'DONE' }, orderBy: { finishedAt: 'desc' }, select: { dateTo: true, finishedAt: true, status: true, createdAt: true } })
  return r ? { dateTo: r.dateTo ? dateKeyOfDbDate(r.dateTo) : null, finishedAt: r.finishedAt } : null
}

/** Nhân viên chưa có mã chấm công (để gán từ danh sách mã chưa khớp). */
export async function employeesWithoutCode() {
  return db.employee.findMany({ where: { status: 'ACTIVE', attendanceCode: null }, orderBy: { code: 'asc' }, select: { id: true, code: true, fullName: true } })
}
