import Link from 'next/link'
import { AlertTriangle, Clock, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Actor } from '@/server/actor'
import { getEmployeeProfile, employeeHistory } from '@/server/services/employees'
import { getIdentityView } from '@/server/services/identity'
import { listPassports } from '@/server/services/trips'
import { PassportSheet } from '@/components/trips/passport-sheet'
import { employeeMemberships, writableOrganizations } from '@/server/services/memberships'
import { Avatar } from '@/components/ui/avatar'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Pagination } from '@/components/ui/pagination'
import { StatusBadge } from '@/components/status-badge'
import { InfoGrid } from './info-grid'
import { UnionChips } from './union-chips'
import { RevealNumber } from './reveal-number'
import { IdentityRequestSheet, IdentitySheet } from './identity-sheet'
import { DependentSheet, RemoveDependentDialog } from './dependent-sheet'
import { CancelRequestButton } from './profile-actions'
import { AddMembershipDialog, EditMembershipDialog, EndMembershipDialog } from './membership-dialogs'
import { CHANGE_GROUP_LABEL, GENDER_LABEL, MEMBERSHIP_STATUS_LABEL, PASSPORT_TYPE_LABEL } from '@/lib/constants'
import { dateKeyOfDbDate, fmtDateKey, fmtDateTime, fmtDbDate } from '@/lib/time'

export type ProfileMode = 'hr' | 'self' | 'view'
type Profile = Awaited<ReturnType<typeof getEmployeeProfile>>

const key = (d: Date | null | undefined) => (d ? dateKeyOfDbDate(d) : '')

export function ProfileHeader({ p, actions }: { p: Profile; actions?: React.ReactNode }) {
  const e = p.emp
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <Avatar name={e.fullName} src={e.avatarFileId ? `/api/files/${e.avatarFileId}` : null} size={72} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{e.fullName}</h1>
          <StatusBadge entity="employee" status={e.status} />
          {p.lateWarningLevel ? <StatusBadge entity="warning" status={String(p.lateWarningLevel)} label={`Cảnh báo đi trễ mức ${p.lateWarningLevel}`} /> : null}
          {p.warnings.cccdExpiring ? (
            <Badge tone={p.warnings.cccdExpired ? 'danger' : 'warning'}>
              <AlertTriangle className="size-3.5" strokeWidth={1.75} aria-hidden /> CCCD {p.warnings.cccdExpired ? 'đã hết hạn' : `hết hạn ${fmtDateKey(p.warnings.cccdExpiring)}`}
            </Badge>
          ) : null}
          {p.warnings.missing.length ? <Badge tone="warning">Hồ sơ thiếu: {p.warnings.missing.join(', ')}</Badge> : null}
        </div>
        <p className="text-sm text-muted-foreground">
          <span className="tabular-nums">{e.code}</span> · {e.position} · {e.orgUnit.name}
          {e.status === 'LEFT' && e.leftOn ? ` · Nghỉ việc từ ${fmtDbDate(e.leftOn)}` : ''}
        </p>
        <UnionChips items={p.unionCodes} />
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

export function InfoSection({ p }: { p: Profile }) {
  const e = p.emp
  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <CardTitle>Thông tin cơ bản</CardTitle>
        <InfoGrid
          items={[
            { label: 'Mã nhân viên', value: e.code },
            { label: 'Họ tên', value: e.fullName },
            { label: 'Ngày sinh', value: fmtDbDate(e.dob) },
            { label: 'Giới tính', value: GENDER_LABEL[e.gender] },
            { label: 'Đơn vị', value: e.orgUnit.name },
            { label: 'Chức vụ', value: e.position },
            { label: 'Ngày vào làm', value: fmtDbDate(e.hireDate) },
            { label: 'Email công ty', value: e.emailWork },
            { label: 'Mã chấm công', value: e.attendanceCode },
          ]}
        />
      </Card>
      <Card className="space-y-4 p-5">
        <CardTitle>Liên lạc</CardTitle>
        <InfoGrid
          items={[
            { label: 'Số điện thoại chính', value: e.phone },
            { label: 'Số điện thoại phụ', value: e.phoneSecondary },
            { label: 'Email cá nhân', value: e.emailPersonal },
            { label: 'Người liên hệ khẩn cấp', value: e.emergencyContactName ? `${e.emergencyContactName}${e.emergencyContactPhone ? ' · ' + e.emergencyContactPhone : ''}` : null },
          ]}
        />
      </Card>
      {p.access.sensitive ? (
        <Card className="space-y-4 p-5">
          <CardTitle>Bảo hiểm</CardTitle>
          <InfoGrid
            items={[
              { label: 'Mã số BHXH', value: e.socialInsuranceNo },
              { label: 'Nơi KCB ban đầu', value: e.healthFacility },
            ]}
          />
        </Card>
      ) : null}
      {p.access.hr ? (
        <Card className="space-y-2 p-5">
          <CardTitle>Tài khoản</CardTitle>
          {e.user ? (
            <p className="text-sm">
              {e.user.email} ·{' '}
              {!e.user.isActive ? <Badge tone="neutral">Đã khóa</Badge> : e.user._count.accounts ? <Badge tone="success">Đang hoạt động</Badge> : <Badge tone="warning">Chưa kích hoạt</Badge>}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Chưa có tài khoản.{' '}
              <Link href="/admin/users" className="text-primary underline">
                Tạo tài khoản
              </Link>
            </p>
          )}
        </Card>
      ) : null}
    </div>
  )
}

function PendingBanner({ label, requestId, own }: { label: string; requestId: string; own: boolean }) {
  return (
    <Alert tone="warning" title="Đang chờ phòng Nhân sự duyệt">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>Đề nghị thay đổi {label.toLowerCase()} đang chờ duyệt. Mục này tạm khóa đến khi có kết quả.</span>
        {own ? <CancelRequestButton id={requestId} /> : null}
      </div>
    </Alert>
  )
}

export async function IdentitySection({ actor, employeeId, mode }: { actor: Actor; employeeId: string; mode: ProfileMode }) {
  const [v, passports] = await Promise.all([getIdentityView(actor, employeeId), listPassports(actor, employeeId)])
  const i = v.identity
  const pending = (g: string) => v.pending.find((r) => r.changeGroup === g)
  const pIdentity = pending('IDENTITY')
  const pAddress = pending('PERMANENT_ADDRESS')
  const initial = {
    cccdIssueDate: key(i?.cccdIssueDate),
    cccdIssuePlace: i?.cccdIssuePlace ?? '',
    cccdExpiryDate: key(i?.cccdExpiryDate),
    permanentAddressLine: i?.permanentAddressLine ?? '',
    permanentWard: i?.permanentWard ?? '',
    permanentProvince: i?.permanentProvince ?? '',
  }
  const fileLink = (f: { id: string; name: string } | null, has: boolean, label: string) =>
    f ? (
      <a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
        <FileText className="size-4" strokeWidth={1.75} aria-hidden /> {label}
      </a>
    ) : has ? (
      <span className="text-muted-foreground">Đã có ({label.toLowerCase()} — cần quyền PII_VIEW)</span>
    ) : null
  return (
    <div className="space-y-4">
      {pIdentity ? <PendingBanner label={CHANGE_GROUP_LABEL.IDENTITY} requestId={pIdentity.id} own={mode === 'self'} /> : null}
      {pAddress ? <PendingBanner label={CHANGE_GROUP_LABEL.PERMANENT_ADDRESS} requestId={pAddress.id} own={mode === 'self'} /> : null}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Căn cước công dân</CardTitle>
          {mode === 'hr' ? <IdentitySheet employeeId={employeeId} initial={initial} exists={!!i} /> : null}
          {mode === 'self' && !pIdentity ? (
            <IdentityRequestSheet
              group="IDENTITY"
              initial={initial}
              needAddress={!i}
              trigger={
                <Button variant="outline" size="sm">
                  <Pencil strokeWidth={1.75} /> {i ? 'Đề nghị thay đổi' : 'Khai báo CCCD'}
                </Button>
              }
            />
          ) : null}
        </div>
        {i ? (
          <InfoGrid
            items={[
              { label: 'Số CCCD', value: <RevealNumber masked={i.cccdMasked} employeeId={employeeId} allowed={v.access.fullPii} /> },
              { label: 'Ngày cấp', value: fmtDbDate(i.cccdIssueDate) },
              { label: 'Nơi cấp', value: i.cccdIssuePlace },
              { label: 'Ngày hết hạn', value: fmtDbDate(i.cccdExpiryDate) },
              { label: 'Ảnh mặt trước', value: fileLink(i.front, i.hasFront, 'Mặt trước') },
              { label: 'Ảnh mặt sau', value: fileLink(i.back, i.hasBack, 'Mặt sau') },
            ]}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Chưa khai báo CCCD.</p>
        )}
      </Card>
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Hộ chiếu</CardTitle>
          {mode === 'hr' ? <PassportSheet employeeId={employeeId} /> : null}
        </div>
        {passports.length ? (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <TR>
                  <TH>Số</TH>
                  <TH>Loại</TH>
                  <TH>Ngày cấp</TH>
                  <TH>Ngày hết hạn</TH>
                  <TH>Nơi giữ</TH>
                  <TH>Trạng thái</TH>
                  {mode === 'hr' ? <TH /> : null}
                </TR>
              </THead>
              <TBody>
                {passports.map((p) => (
                  <TR key={p.id}>
                    <TD className="tabular-nums">{p.masked}</TD>
                    <TD>{PASSPORT_TYPE_LABEL[p.type]}</TD>
                    <TD>{fmtDateKey(p.issuedOn)}</TD>
                    <TD>{fmtDateKey(p.expiresOn)}</TD>
                    <TD>{p.heldByOrg ? 'Đơn vị giữ' : 'Cá nhân giữ'}</TD>
                    <TD>{p.isCurrent ? <Badge tone="success">Hiện hành</Badge> : <Badge tone="neutral">Đã thay</Badge>}</TD>
                    {mode === 'hr' ? (
                      <TD className="text-right">
                        <PassportSheet employeeId={employeeId} initial={{ id: p.id, type: p.type, issuedOn: p.issuedOn, expiresOn: p.expiresOn, heldByOrg: p.heldByOrg }} />
                      </TD>
                    ) : null}
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có hộ chiếu.</p>
        )}
      </Card>
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Địa chỉ</CardTitle>
          {mode === 'self' && i && !pAddress ? (
            <IdentityRequestSheet
              group="PERMANENT_ADDRESS"
              initial={initial}
              needAddress
              trigger={
                <Button variant="outline" size="sm">
                  <Pencil strokeWidth={1.75} /> Đề nghị đổi thường trú
                </Button>
              }
            />
          ) : null}
        </div>
        <InfoGrid
          items={[
            { label: 'Thường trú', value: i ? [i.permanentAddressLine, i.permanentWard, i.permanentProvince].filter(Boolean).join(', ') : null },
            { label: 'Nơi ở hiện tại', value: i ? [i.currentAddressLine, i.currentWard, i.currentProvince].filter(Boolean).join(', ') || null : null },
          ]}
        />
        {mode === 'self' ? <p className="text-xs text-muted-foreground">Nơi ở hiện tại sửa trực tiếp ở tab Thông tin.</p> : null}
      </Card>
    </div>
  )
}

export async function DependentsSection({ actor, employeeId, mode }: { actor: Actor; employeeId: string; mode: ProfileMode }) {
  const v = await getIdentityView(actor, employeeId)
  const pendingFor = (id: string | null, g: string) => v.pending.find((r) => r.changeGroup === g && (r.targetId ?? null) === id)
  const pendingAdds = v.pending.filter((r) => r.changeGroup === 'DEPENDENT_ADD')
  const editMode = mode === 'hr' ? 'direct' : 'request'
  const canWrite = mode === 'hr' || mode === 'self'
  return (
    <div className="space-y-4">
      {pendingAdds.map((r) => (
        <PendingBanner key={r.id} label="Thêm thân nhân" requestId={r.id} own={mode === 'self'} />
      ))}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Thân nhân đóng bảo hiểm</CardTitle>
          {canWrite ? (
            <DependentSheet
              employeeId={employeeId}
              mode={editMode}
              title={mode === 'self' ? 'Đề nghị thêm thân nhân' : 'Thêm thân nhân'}
              trigger={
                <Button variant="outline" size="sm">
                  <Plus strokeWidth={1.75} /> {mode === 'self' ? 'Đề nghị thêm' : 'Thêm thân nhân'}
                </Button>
              }
            />
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <Table>
            <THead>
              <TR>
                <TH>Họ tên</TH>
                <TH>Quan hệ</TH>
                <TH>Ngày sinh</TH>
                <TH>Số CCCD/định danh</TH>
                <TH>Mã BHYT</TH>
                <TH>Đang đóng BHYT</TH>
                {canWrite ? (
                  <TH className="w-40">
                    <span className="sr-only">Thao tác</span>
                  </TH>
                ) : null}
              </TR>
            </THead>
            <TBody>
              {v.dependents.length === 0 ? <EmptyRow colSpan={canWrite ? 7 : 6}>Chưa khai báo thân nhân.</EmptyRow> : null}
              {v.dependents.map((d) => {
                const pend = pendingFor(d.id, 'DEPENDENT_UPDATE') ?? pendingFor(d.id, 'DEPENDENT_REMOVE')
                return (
                  <TR key={d.id}>
                    <TD className="font-medium">
                      {d.fullName}
                      {pend ? (
                        <Badge tone="warning" className="ml-2">
                          <Clock className="size-3" strokeWidth={1.75} aria-hidden /> Chờ duyệt
                        </Badge>
                      ) : null}
                    </TD>
                    <TD>{d.relation}</TD>
                    <TD>{fmtDbDate(d.dob)}</TD>
                    <TD>{d.hasId ? <RevealNumber masked={d.idMasked} employeeId={employeeId} kind="dependent" dependentId={d.id} allowed={v.access.fullPii} /> : '—'}</TD>
                    <TD>{d.healthInsuranceNo ?? '—'}</TD>
                    <TD>{d.isInsured ? <Badge tone="success">Đang đóng</Badge> : <Badge tone="neutral">Không</Badge>}</TD>
                    {canWrite ? (
                      <TD className="text-right whitespace-nowrap">
                        {pend && mode === 'self' ? (
                          <CancelRequestButton id={pend.id} />
                        ) : (
                          <>
                            <DependentSheet
                              employeeId={employeeId}
                              dependentId={d.id}
                              mode={editMode}
                              title={mode === 'self' ? 'Đề nghị sửa thân nhân' : 'Sửa thân nhân'}
                              trigger={
                                <Button variant="ghost" size="sm" aria-label={`Sửa ${d.fullName}`}>
                                  <Pencil strokeWidth={1.75} />
                                </Button>
                              }
                            />
                            <RemoveDependentDialog
                              employeeId={employeeId}
                              dependentId={d.id}
                              name={d.fullName}
                              mode={editMode}
                              trigger={
                                <Button variant="ghost" size="sm" aria-label={`Ngưng ${d.fullName}`}>
                                  <Trash2 strokeWidth={1.75} />
                                </Button>
                              }
                            />
                          </>
                        )}
                      </TD>
                    ) : null}
                  </TR>
                )
              })}
            </TBody>
          </Table>
        </div>
      </Card>
    </div>
  )
}

export async function UnionsSection({ actor, employeeId, gender, mode }: { actor: Actor; employeeId: string; gender: 'MALE' | 'FEMALE'; mode: ProfileMode }) {
  const [rows, orgs] = await Promise.all([employeeMemberships(actor, employeeId), mode === 'hr' ? writableOrganizations(actor) : Promise.resolve([])])
  const writable = new Set(orgs.map((o) => o.id))
  return (
    <div className="space-y-4">
      {mode === 'hr' ? (
        <div className="flex justify-end">
          <AddMembershipDialog employeeId={employeeId} gender={gender} orgs={orgs} activeOrgIds={rows.filter((r) => r.status === 'ACTIVE').map((r) => r.organization.id)} />
        </div>
      ) : null}
      {rows.length === 0 ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Chưa tham gia tổ chức đoàn thể nào.</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((m) => (
          <Card key={m.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>{m.organization.name}</CardTitle>
              <StatusBadge entity="membership" status={m.status} label={MEMBERSHIP_STATUS_LABEL[m.status]} />
            </div>
            <InfoGrid
              items={[
                { label: 'Ngày gia nhập', value: fmtDbDate(m.joinedOn) },
                { label: 'Chi đoàn / chi bộ / tổ', value: m.cellName },
                { label: 'Chức vụ', value: m.positionTitle },
                ...(m.endedOn ? [{ label: 'Ngày kết thúc', value: fmtDbDate(m.endedOn) }] : []),
                ...(m.party
                  ? [
                      { label: 'Ngày vào Đảng', value: fmtDbDate(m.party.admittedOn) },
                      { label: 'Ngày chính thức', value: m.party.officialOn ? fmtDbDate(m.party.officialOn) : <Badge tone="warning">Dự bị</Badge> },
                      { label: 'Số thẻ Đảng viên', value: m.party.cardMasked },
                    ]
                  : []),
              ]}
            />
            {m.note ? <p className="text-xs text-muted-foreground">{m.note}</p> : null}
            {mode === 'hr' && writable.has(m.organization.id) && m.status === 'ACTIVE' ? (
              <div className="flex gap-1 border-t border-border pt-2">
                <EditMembershipDialog m={m} />
                <EndMembershipDialog id={m.id} orgName={m.organization.name} />
              </div>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  )
}

/** Tab của module chưa xây (Công tác, Thành tích, Xếp loại, Chấm công) — hiển thị rỗng đến phase tương ứng. */
export function EmptyTab({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{text}</p>
}

const ACTION_LABEL: Record<string, string> = {
  'employee.create': 'Tạo hồ sơ',
  'employee.update': 'Sửa hồ sơ',
  'employee.import_update': 'Cập nhật từ file Excel',
  'employee.contact': 'Sửa liên lạc',
  'employee.left': 'Cho nghỉ việc',
  'employee.profile_reviewed': 'Xác nhận hồ sơ đúng',
  'identity.update': 'Sửa CCCD / địa chỉ',
  'dependent.add': 'Thêm thân nhân',
  'dependent.update': 'Sửa thân nhân',
  'dependent.remove': 'Ngưng thân nhân',
  'profile_change.request': 'Gửi đề nghị thay đổi',
  'profile_change.cancel': 'Hủy đề nghị thay đổi',
  'profile_change.approve': 'Duyệt đề nghị thay đổi',
  'profile_change.reject': 'Từ chối đề nghị thay đổi',
  'membership.add': 'Thêm vào tổ chức',
  'membership.update': 'Sửa tư cách thành viên',
  'membership.end': 'Kết thúc sinh hoạt',
}

const FIELD_LABEL: Record<string, string> = {
  code: 'Mã NV',
  attendanceCode: 'Mã chấm công',
  fullName: 'Họ tên',
  dob: 'Ngày sinh',
  gender: 'Giới tính',
  orgUnitId: 'Đơn vị',
  position: 'Chức vụ',
  phone: 'SĐT',
  phoneSecondary: 'SĐT phụ',
  emailWork: 'Email công ty',
  emailPersonal: 'Email cá nhân',
  emergencyContactName: 'Liên hệ khẩn cấp',
  emergencyContactPhone: 'SĐT khẩn cấp',
  hireDate: 'Ngày vào làm',
  socialInsuranceNo: 'Mã BHXH',
  healthFacility: 'Nơi KCB',
  avatarFileId: 'Ảnh đại diện',
  cccd: 'Số CCCD',
  idNumber: 'Số định danh',
  cardNo: 'Số thẻ Đảng',
  cccdIssueDate: 'Ngày cấp',
  cccdIssuePlace: 'Nơi cấp',
  cccdExpiryDate: 'Ngày hết hạn',
  cccdFrontFileId: 'Ảnh mặt trước',
  cccdBackFileId: 'Ảnh mặt sau',
  permanentAddressLine: 'Thường trú',
  permanentWard: 'Phường/xã thường trú',
  permanentProvince: 'Tỉnh/thành thường trú',
  currentAddressLine: 'Nơi ở hiện tại',
  currentWard: 'Phường/xã hiện tại',
  currentProvince: 'Tỉnh/thành hiện tại',
  relation: 'Quan hệ',
  healthInsuranceNo: 'Mã BHYT',
  insuranceScheme: 'Hình thức',
  insuredFrom: 'Từ ngày',
  insuredTo: 'Đến ngày',
  isInsured: 'Đang đóng BHYT',
  organization: 'Tổ chức',
  joinedOn: 'Ngày gia nhập',
  cellName: 'Chi đoàn/chi bộ',
  positionTitle: 'Chức vụ',
  status: 'Trạng thái',
  endedOn: 'Ngày kết thúc',
  leftOn: 'Ngày nghỉ',
  note: 'Ghi chú',
  group: 'Nhóm',
}
const HIDDEN = new Set(['requestId', 'source', 'unmanagedUnits'])

function fmtVal(k: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (v === true && ['cccd', 'idNumber', 'cardNo'].includes(k)) return '(đã thay đổi)'
  if (typeof v === 'boolean') return v ? 'Có' : 'Không'
  if (k === 'gender') return GENDER_LABEL[v as 'MALE'] ?? String(v)
  if (k === 'group') return CHANGE_GROUP_LABEL[v as 'IDENTITY'] ?? String(v)
  if (k === 'status') return MEMBERSHIP_STATUS_LABEL[v as 'ACTIVE'] ?? (v === 'LEFT' ? 'Nghỉ việc' : String(v))
  if (k.endsWith('FileId')) return 'tệp mới'
  if (k === 'orgUnitId') return 'đơn vị khác'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return fmtDateKey(v)
  return String(v)
}

export async function HistorySection({ actor, employeeId, page, hrefFor }: { actor: Actor; employeeId: string; page: number; hrefFor: (p: number) => string }) {
  const h = await employeeHistory(actor, employeeId, page)
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH className="w-40">Thời điểm</TH>
              <TH className="w-40">Người thực hiện</TH>
              <TH className="w-48">Thao tác</TH>
              <TH>Thay đổi (cũ → mới)</TH>
            </TR>
          </THead>
          <TBody>
            {h.rows.length === 0 ? <EmptyRow colSpan={4}>Chưa có thay đổi nào.</EmptyRow> : null}
            {h.rows.map((r) => {
              const keys = [...new Set([...Object.keys(r.before ?? {}), ...Object.keys(r.after ?? {})])].filter((k) => !HIDDEN.has(k))
              return (
                <TR key={r.id}>
                  <TD className="whitespace-nowrap tabular-nums">{fmtDateTime(r.at)}</TD>
                  <TD>{r.actorName}</TD>
                  <TD>{ACTION_LABEL[r.action] ?? r.action}</TD>
                  <TD>
                    {keys.length ? (
                      <ul className="space-y-0.5 text-sm">
                        {keys.map((k) => (
                          <li key={k}>
                            <span className="text-muted-foreground">{FIELD_LABEL[k] ?? k}:</span>{' '}
                            {r.before && k in r.before && r.action !== 'membership.add' ? (
                              <>
                                <span className="line-through decoration-muted-foreground/60">{fmtVal(k, r.before[k])}</span> →{' '}
                              </>
                            ) : null}
                            <span>{fmtVal(k, r.after?.[k])}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TD>
                </TR>
              )
            })}
          </TBody>
        </Table>
      </div>
      <Pagination page={h.page} pageSize={h.pageSize} total={h.total} hrefFor={hrefFor} />
    </div>
  )
}
