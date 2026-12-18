import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { assertRole, hasRole, type Actor } from '@/server/actor'
import { addDaysKey, type DateKey } from '@/lib/time'

/**
 * Nhật ký kiểm toán (App Flow 8 + 9.3): ADMIN xem tất cả; HR chỉ xem sự kiện nghiệp vụ
 * (không có đăng nhập, phân quyền, cấu hình hệ thống). Chỉ đọc — bảng audit_logs chỉ ghi thêm (Schema 6.10).
 */
const SYSTEM_MODULES = ['auth', 'user', 'catalog', 'rules', 'email', 'email_template', 'org_unit', 'shift'] as const
export const SYSTEM_PREFIXES = [...SYSTEM_MODULES.map((m) => `${m}.`), 'export.audit_log']

export const MODULE_LABEL: Record<string, string> = {
  auth: 'Đăng nhập',
  user: 'Tài khoản',
  employee: 'Hồ sơ',
  identity: 'Giấy tờ',
  pii: 'Dữ liệu nhạy cảm',
  party: 'Thông tin Đảng viên',
  profile_change: 'Yêu cầu sửa hồ sơ',
  membership: 'Đoàn thể',
  passport: 'Hộ chiếu',
  trip: 'Công tác',
  award: 'Khen thưởng',
  rating: 'Xếp loại',
  attendance: 'Chấm công',
  late: 'Đi trễ',
  leave: 'Nghỉ phép',
  makeup: 'Công bù',
  holiday: 'Ngày lễ',
  shift: 'Ca làm việc',
  org_unit: 'Đơn vị',
  rules: 'Quy tắc',
  catalog: 'Danh mục',
  email: 'Email',
  email_template: 'Mẫu email',
  export: 'Xuất dữ liệu',
}

export type AuditFilter = { q?: string; module?: string; entity?: string; from?: DateKey; to?: DateKey; page?: number }

async function whereFor(actor: Actor, f: AuditFilter) {
  if (!hasRole(actor, 'ADMIN')) assertRole(actor, 'HR')
  const and: object[] = []
  if (!hasRole(actor, 'ADMIN')) and.push(...SYSTEM_PREFIXES.map((p) => ({ NOT: { action: { startsWith: p } } })))
  if (f.module) and.push({ action: { startsWith: `${f.module}.` } })
  if (f.entity) and.push({ OR: [{ entityType: f.entity }, { entityId: f.entity }] })
  if (f.from) and.push({ at: { gte: new Date(`${f.from}T00:00:00+07:00`) } })
  if (f.to) and.push({ at: { lt: new Date(`${addDaysKey(f.to, 1)}T00:00:00+07:00`) } })
  if (f.q?.trim()) {
    const users = await db.user.findMany({ where: { OR: [{ name: { contains: f.q.trim(), mode: 'insensitive' } }, { email: { contains: f.q.trim(), mode: 'insensitive' } }] }, select: { id: true }, take: 200 })
    and.push({ actorUserId: { in: users.map((u) => u.id) } })
  }
  return { AND: and }
}

const ENTITY_LINK: Record<string, (id: string) => string> = {
  employee: (id) => `/employees/${id}`,
  overseas_trip: (id) => `/trips/${id}`,
  user: () => '/admin/users',
  makeup_request: (id) => `/me/makeup/${id}`,
  attendance_import: (id) => `/attendance/imports/${id}`,
  rule_set: (id) => `/admin/rules?v=${id}`,
  award_type: () => '/admin/catalogs?tab=awards',
  union_organization: () => '/admin/catalogs?tab=unions',
}

async function decorate<T extends { actorUserId: string | null; entityType: string; entityId: string | null }>(rows: T[]) {
  const users = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorUserId).filter((x): x is string => !!x))] } }, select: { id: true, name: true, email: true } })
  const by = new Map(users.map((u) => [u.id, u]))
  return rows.map((r) => {
    const u = r.actorUserId ? by.get(r.actorUserId) : undefined
    return { ...r, actorName: u ? u.name : r.actorUserId ? 'Tài khoản đã xóa' : 'Hệ thống', actorEmail: u?.email ?? null, link: r.entityId && ENTITY_LINK[r.entityType] ? ENTITY_LINK[r.entityType]!(r.entityId) : null }
  })
}

export async function listAuditLogs(actor: Actor, f: AuditFilter, pageSize = 50) {
  const where = await whereFor(actor, f)
  const page = Math.max(1, f.page ?? 1)
  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, select: { id: true, at: true, actorUserId: true, action: true, entityType: true, entityId: true, ip: true, before: true, after: true } }),
  ])
  const modules = await db.$queryRaw<{ m: string }[]>`SELECT DISTINCT split_part(action, '.', 1) AS m FROM audit_logs ORDER BY 1`
  const visible = modules.map((x) => x.m).filter((m) => hasRole(actor, 'ADMIN') || !(SYSTEM_MODULES as readonly string[]).includes(m))
  return { total, page, pageSize, rows: await decorate(rows.map((r) => ({ ...r, id: r.id.toString() }))), modules: visible }
}

/** Xuất CSV theo bộ lọc (tối đa 50.000 dòng); ghi audit export. */
export async function auditCsv(actor: Actor, f: AuditFilter) {
  const where = await whereFor(actor, f)
  const rows = await decorate(
    (await db.auditLog.findMany({ where, orderBy: { id: 'desc' }, take: 50_000, select: { id: true, at: true, actorUserId: true, action: true, entityType: true, entityId: true, ip: true, before: true, after: true } })).map((r) => ({ ...r, id: r.id.toString() })),
  )
  await audit(actor, 'export.audit_log', { type: 'report', id: 'audit_log' }, { after: { rows: rows.length, filter: { ...f, page: undefined } } })
  const esc = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const fmt = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium' })
  const head = ['Thời gian', 'Người thực hiện', 'Email', 'Hành động', 'Đối tượng', 'Mã đối tượng', 'IP', 'Trước', 'Sau']
  const lines = rows.map((r) => [fmt.format(r.at), r.actorName, r.actorEmail, r.action, r.entityType, r.entityId, r.ip, r.before, r.after].map(esc).join(','))
  return '\uFEFF' + [head.join(','), ...lines].join('\r\n')
}

export function parseAuditFilter(sp: URLSearchParams | Record<string, string | undefined>): AuditFilter {
  const get = (k: string) => (sp instanceof URLSearchParams ? (sp.get(k) ?? undefined) : sp[k]) || undefined
  const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined)
  return { q: get('q'), module: get('module')?.replace(/[^a-z_]/g, ''), entity: get('entity'), from: date(get('from')), to: date(get('to')), page: Number(get('page')) || 1 }
}
