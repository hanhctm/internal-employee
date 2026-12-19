import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, hasPermission, type Actor } from '@/server/actor'
import { auditType, upsertParty } from '@/server/services/memberships'
import { buildErrorFile, buildTemplate, cellText, loadImportFile, parseDateCell, rawText, readTemplateSheet, type TemplateColumn } from '@/server/excel/template-import'
import { fieldErrorsOf } from '@/lib/schemas'
import { membershipSchema, type MembershipInput } from '@/lib/schemas/employees'
import { dbDate, todayKey } from '@/lib/time'

/**
 * Nhập thành viên đoàn thể từ Excel — chuyển đổi dữ liệu (PRD 8.2 bước 1).
 * Chỉ thêm tư cách đang sinh hoạt; người đã là thành viên được bỏ qua để nhập lại cùng file an toàn.
 */
const SHEET = 'Đoàn thể'
const MAX_ROWS = 5000
const COLUMNS: TemplateColumn[] = [
  { key: 'code', header: 'Mã NV', required: true, width: 12 },
  { key: 'org', header: 'Mã tổ chức', required: true, width: 14, list: "'Danh mục'!$A$2:$A$50" },
  { key: 'joinedOn', header: 'Ngày gia nhập (dd/mm/yyyy)', required: true, width: 16, date: true },
  { key: 'cellName', header: 'Chi đoàn / chi bộ / tổ', width: 22 },
  { key: 'positionTitle', header: 'Chức vụ trong tổ chức', width: 22 },
  { key: 'note', header: 'Ghi chú', width: 24 },
  { key: 'admittedOn', header: 'Ngày vào Đảng', width: 14, date: true },
  { key: 'officialOn', header: 'Ngày chính thức', width: 14, date: true },
  { key: 'cardNo', header: 'Số thẻ Đảng viên', width: 16 },
]
const LABEL: Record<string, string> = {
  joinedOn: 'Ngày gia nhập',
  cellName: 'Chi đoàn / chi bộ / tổ',
  positionTitle: 'Chức vụ',
  note: 'Ghi chú',
  'party.admittedOn': 'Ngày vào Đảng',
  'party.officialOn': 'Ngày chính thức',
  'party.cardNo': 'Số thẻ Đảng viên',
}

type Org = { id: string; code: string; name: string; isParty: boolean; genderRestriction: 'MALE' | 'FEMALE' | null }

async function importableOrgs(actor: Actor): Promise<Org[]> {
  const orgs = await db.unionOrganization.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, code: true, name: true, isParty: true, genderRestriction: true } })
  return orgs.filter((o) => !o.isParty || hasPermission(actor, 'PARTY_VIEW'))
}

export async function buildMembershipTemplate(actor: Actor): Promise<Buffer> {
  const orgs = await importableOrgs(actor)
  const party = orgs.some((o) => o.isParty)
  return buildTemplate({
    sheet: SHEET,
    columns: COLUMNS,
    example: { code: 'NV0001', org: orgs.find((o) => !o.isParty)?.code ?? 'CONGDOAN', joinedOn: '01/07/2020', cellName: 'Tổ công đoàn 1', positionTitle: 'Đoàn viên' },
    guide: [
      'HƯỚNG DẪN NHẬP THÀNH VIÊN ĐOÀN THỂ',
      '',
      '1. Mỗi dòng là một người trong một tổ chức. Một người tham gia nhiều tổ chức thì ghi nhiều dòng. Xóa dòng ví dụ (chữ nghiêng) trước khi nhập.',
      '2. Cột có dấu * là bắt buộc. Ngày ghi dạng dd/mm/yyyy. Mã tổ chức lấy ở sheet “Danh mục”.',
      '3. Nhân viên phải có hồ sơ đang làm việc (nhập hồ sơ nhân viên trước). Hội Phụ nữ chỉ nhận nhân viên nữ.',
      party
        ? '4. Đảng viên: ghi Mã tổ chức Đảng, Ngày vào Đảng (bắt buộc), Ngày chính thức nếu đã chính thức, Số thẻ nếu có. Ngày gia nhập để trống thì lấy theo Ngày vào Đảng.'
        : '4. Tài khoản của bạn không có quyền xem thông tin Đảng viên nên không nhập được tổ chức Đảng; để trống 3 cột Đảng viên.',
      '5. Người đã là thành viên đang sinh hoạt của tổ chức đó được bỏ qua, không ghi đè. Muốn sửa thì sửa trong hồ sơ nhân viên.',
      '6. Sau khi nhập, tải file lỗi (nếu có), sửa đúng các dòng được báo rồi nhập lại file đó.',
      '',
      `Tối đa ${MAX_ROWS} dòng mỗi lần nhập.`,
    ],
    catalog: [
      { header: 'Mã tổ chức', width: 14, values: orgs.map((o) => o.code) },
      { header: 'Tên tổ chức', width: 40, values: orgs.map((o) => o.name + (o.genderRestriction === 'FEMALE' ? ' (chỉ nữ)' : '')) },
    ],
  })
}

export type MembershipImportRow = { row: number; code: string; fullName: string; org: string; action: 'create' | 'skip' | 'error'; errors: string[]; raw: string[] }
type Parsed = MembershipImportRow & { data?: MembershipInput; orgRef?: Org }

async function parseRows(actor: Actor, buf: Buffer): Promise<Parsed[]> {
  const sheet = await readTemplateSheet(buf, SHEET, COLUMNS, MAX_ROWS)
  const [orgs, allOrgs] = await Promise.all([importableOrgs(actor), db.unionOrganization.findMany({ select: { code: true, isParty: true, isActive: true } })])
  const orgByCode = new Map(orgs.map((o) => [o.code.toUpperCase(), o]))
  const codes = [...new Set(sheet.map((r) => cellText(r.cells[0]).toUpperCase()).filter(Boolean))]
  const emps = await db.employee.findMany({ where: { code: { in: codes, mode: 'insensitive' } }, select: { id: true, code: true, fullName: true, gender: true, status: true } })
  const empByCode = new Map(emps.map((e) => [e.code.toUpperCase(), e]))
  const active = await db.membership.findMany({ where: { employeeId: { in: emps.map((e) => e.id) }, status: 'ACTIVE' }, select: { employeeId: true, organizationId: true } })
  const activeKey = new Set(active.map((m) => `${m.employeeId}|${m.organizationId}`))
  const seen = new Map<string, number>()
  const today = todayKey()

  return sheet.map(({ row, cells }) => {
    const v = Object.fromEntries(COLUMNS.map((c, i) => [c.key, cellText(cells[i])])) as Record<string, string>
    const raw = COLUMNS.map((c, i) => rawText(cells[i], c.date))
    const errors: string[] = []
    const emp = v.code ? empByCode.get(v.code.toUpperCase()) : undefined
    const org = v.org ? orgByCode.get(v.org.toUpperCase()) : undefined
    const p: Parsed = { row, code: v.code ?? '', fullName: emp?.fullName ?? '', org: org?.name ?? v.org ?? '', action: 'error', errors, raw }

    if (!v.code) errors.push('Thiếu Mã NV')
    else if (!emp) errors.push(`Không có nhân viên mã ${v.code}`)
    else if (emp.status !== 'ACTIVE') errors.push('Nhân viên đã nghỉ việc')
    if (!v.org) errors.push('Thiếu Mã tổ chức')
    else if (!org) {
      const known = allOrgs.find((o) => o.code.toUpperCase() === v.org!.toUpperCase())
      errors.push(known?.isActive && known.isParty ? 'Không có quyền nhập thông tin Đảng viên (cần quyền xem Đảng viên)' : `Không có tổ chức mã ${v.org}`)
    }

    const dates: Record<string, string | null> = {}
    for (const k of ['joinedOn', 'admittedOn', 'officialOn']) {
      const d = parseDateCell(cells[COLUMNS.findIndex((c) => c.key === k)] ?? null)
      if (d === 'invalid') errors.push(`${LABEL[k] ?? LABEL[`party.${k}`]}: ngày không hợp lệ (dd/mm/yyyy)`)
      dates[k] = d === 'invalid' ? null : d
    }
    const hasPartyCols = !!(v.admittedOn || v.officialOn || v.cardNo)
    if (org && !org.isParty && hasPartyCols) errors.push('Chỉ ghi Ngày vào Đảng / Số thẻ cho tổ chức Đảng')
    if (org?.isParty && !dates.admittedOn && !errors.some((e) => e.startsWith('Ngày vào Đảng'))) errors.push('Thiếu Ngày vào Đảng')
    const joinedOn = dates.joinedOn ?? (org?.isParty ? dates.admittedOn : null)
    if (!joinedOn && !errors.some((e) => e.startsWith('Ngày gia nhập'))) errors.push('Thiếu Ngày gia nhập')
    for (const [k, d] of Object.entries(dates)) if (d && d > today) errors.push(`${LABEL[k] ?? LABEL[`party.${k}`]} không được sau hôm nay`)
    if (emp && org?.genderRestriction && emp.gender !== org.genderRestriction) errors.push(`${org.name} chỉ gồm nhân viên ${org.genderRestriction === 'FEMALE' ? 'nữ' : 'nam'}`)

    if (emp && org) {
      const key = `${emp.id}|${org.id}`
      const dup = seen.get(key)
      if (dup) errors.push(`Trùng với dòng ${dup}`)
      else seen.set(key, row)
      if (!errors.length && activeKey.has(key)) {
        p.action = 'skip'
        errors.push('Đã là thành viên đang sinh hoạt — bỏ qua')
        return p
      }
    }
    if (errors.length || !emp || !org || !joinedOn) return p

    const parsed = membershipSchema.safeParse({
      employeeId: emp.id,
      organizationId: org.id,
      joinedOn,
      cellName: v.cellName ?? '',
      positionTitle: v.positionTitle ?? '',
      note: v.note ?? '',
      party: org.isParty ? { admittedOn: dates.admittedOn, officialOn: dates.officialOn ?? '', cardNo: v.cardNo ?? '' } : null,
    })
    if (!parsed.success) {
      for (const [k, msg] of Object.entries(fieldErrorsOf(parsed.error))) errors.push(LABEL[k] ? `${LABEL[k]}: ${msg}` : msg)
      return p
    }
    p.action = 'create'
    p.data = parsed.data
    p.orgRef = org
    return p
  })
}

const strip = (rows: Parsed[]): MembershipImportRow[] => rows.map(({ row, code, fullName, org, action, errors, raw }) => ({ row, code, fullName, org, action, errors, raw }))

export async function previewMembershipImport(actor: Actor, fileId: string) {
  const rows = await parseRows(actor, await loadImportFile(actor, fileId, 'Nhập đoàn thể'))
  return {
    rows: strip(rows),
    total: rows.length,
    creates: rows.filter((r) => r.action === 'create').length,
    skips: rows.filter((r) => r.action === 'skip').length,
    errors: rows.filter((r) => r.action === 'error').length,
  }
}

export async function importMemberships(actor: Actor, fileId: string) {
  const rows = await parseRows(actor, await loadImportFile(actor, fileId, 'Nhập đoàn thể'))
  let created = 0
  const failed: Parsed[] = []
  for (const p of rows) {
    if (p.action !== 'create' || !p.data || !p.orgRef) {
      if (p.action === 'error') failed.push(p)
      continue
    }
    const d = p.data
    const org = p.orgRef
    try {
      await db.$transaction(async (tx) => {
        // Kiểm tra lại trong giao dịch: trùng tư cách đang sinh hoạt
        if (await tx.membership.count({ where: { employeeId: d.employeeId, organizationId: org.id, status: 'ACTIVE' } })) throw new BusinessError('Đã là thành viên đang sinh hoạt')
        const m = await tx.membership.create({
          data: { employeeId: d.employeeId, organizationId: org.id, joinedOn: dbDate(d.joinedOn), cellName: d.cellName ?? null, positionTitle: d.positionTitle ?? null, note: d.note ?? null },
          select: { id: true },
        })
        if (org.isParty && d.party) await upsertParty(tx, m.id, d.party)
        await audit(actor, 'membership.add', { type: auditType(org), id: d.employeeId }, { after: { organization: org.name, joinedOn: d.joinedOn, cellName: d.cellName ?? null, positionTitle: d.positionTitle ?? null, source: 'import' }, tx })
      })
      created++
    } catch (err) {
      p.action = 'error'
      p.errors.push(err instanceof BusinessError ? err.message : 'Không ghi được dòng này (lỗi hệ thống)')
      failed.push(p)
    }
  }
  const skipped = rows.filter((r) => r.action === 'skip').length
  const errorFileId = failed.length ? await buildErrorFile(actor, { sheet: SHEET, columns: COLUMNS, fileName: 'loi-nhap-doan-the.xlsx', rows: failed }) : null
  await audit(actor, 'membership.import', { type: 'import', id: fileId }, { after: { total: rows.length, created, skipped, failed: failed.length } })
  return { total: rows.length, created, skipped, failed: failed.length, errorFileId, errors: strip(failed) }
}
