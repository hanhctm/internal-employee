import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Download } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, NotFoundError, hasRole, hasPermission } from '@/server/actor'
import { orgMembers } from '@/server/services/memberships'
import { orgUnitOptions } from '@/server/services/employees'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Pagination } from '@/components/ui/pagination'
import { StatusBadge } from '@/components/status-badge'
import { BulkAddDialog } from '@/components/employees/membership-dialogs'
import { GENDER_LABEL, MEMBERSHIP_STATUS_LABEL } from '@/lib/constants'
import { fmtDbDate } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Thành viên tổ chức' }

export default async function UnionMembersPage({ params, searchParams }: { params: Promise<{ orgCode: string }>; searchParams: SearchParams }) {
  const actor = await requirePageActor()
  const { orgCode } = await params
  const sp = await searchParams
  let data: Awaited<ReturnType<typeof orgMembers>>
  try {
    data = await orgMembers(actor, orgCode, { status: str(sp.status), unit: str(sp.unit), q: str(sp.q), page: pageOf(sp.page) })
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  const { org } = data
  const units = await orgUnitOptions()
  const canWrite = hasRole(actor, 'HR') && (!org.isParty || hasPermission(actor, 'PARTY_VIEW'))
  const canProfile = hasRole(actor, 'HR', 'LEADER')
  return (
    <div className="space-y-6">
      <PageHeader
        title={org.name}
        crumbs={[{ label: 'Đoàn thể', href: '/unions' }, { label: org.name }]}
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/api/exports/unions?org=${org.code}`}>
                <Download strokeWidth={1.75} /> Xuất Excel
              </a>
            </Button>
            {canWrite && !org.isParty ? <BulkAddDialog org={{ id: org.id, name: org.name }} /> : null}
          </>
        }
        description={org.isParty ? 'Thông tin Đảng viên — chỉ người có quyền PARTY_VIEW xem được. Thêm Đảng viên trong tab Đoàn thể của từng hồ sơ.' : org.genderRestriction === 'FEMALE' ? 'Chỉ gồm nhân viên nữ.' : undefined}
      />
      <FilterBar>
        <SearchFilter placeholder="Tìm theo họ tên, mã NV…" />
        <SelectFilter name="unit" label="Đơn vị" options={units.map((u) => ({ value: u.id, label: '\u00a0\u00a0'.repeat(u.depth) + u.name }))} />
        <SelectFilter name="status" label="Trạng thái" allLabel={null} options={Object.entries(MEMBERSHIP_STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
      </FilterBar>
      <p className="text-sm text-muted-foreground">{data.total} thành viên</p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Mã NV</TH>
              <TH>Họ tên</TH>
              <TH>Giới tính</TH>
              <TH>Đơn vị</TH>
              <TH>Ngày gia nhập</TH>
              <TH>Chi đoàn / chi bộ / tổ</TH>
              <TH>Chức vụ</TH>
              {org.isParty ? <TH>Đảng viên</TH> : null}
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={org.isParty ? 9 : 8}>Không có thành viên phù hợp.</EmptyRow> : null}
            {data.rows.map((m) => (
              <TR key={m.id}>
                <TD className="tabular-nums">{m.employee.code}</TD>
                <TD>
                  {canProfile ? (
                    <Link href={`/employees/${m.employee.id}?tab=unions`} className="font-medium hover:underline">
                      {m.employee.fullName}
                    </Link>
                  ) : (
                    <span className="font-medium">{m.employee.fullName}</span>
                  )}
                </TD>
                <TD>{GENDER_LABEL[m.employee.gender]}</TD>
                <TD>{m.employee.orgUnit.name}</TD>
                <TD>{fmtDbDate(m.joinedOn)}</TD>
                <TD>{m.cellName ?? '—'}</TD>
                <TD>{m.positionTitle ?? '—'}</TD>
                {org.isParty ? <TD>{m.partyDetails?.officialOn ? <Badge tone="success">Chính thức</Badge> : <Badge tone="warning">Dự bị</Badge>}</TD> : null}
                <TD>
                  <StatusBadge entity="membership" status={m.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith(`/unions/${org.code}`, sp, { page: p })} />
    </div>
  )
}
