import type { Metadata } from 'next'
import Link from 'next/link'
import { Download, FileUp, UserPlus } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { canSeeParty, listEmployees, orgUnitOptions, type EmployeeFilter } from '@/server/services/employees'
import { unionOrganizations } from '@/server/services/accounts'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { UnionFilter } from '@/components/employees/union-filter'
import { UnionChips } from '@/components/employees/union-chips'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { StatusBadge } from '@/components/status-badge'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Nhân viên' }

export default async function EmployeesPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR', 'LEADER', 'MANAGER'] })
  const sp = await searchParams
  const isHr = hasRole(actor, 'HR')
  const party = canSeeParty(actor)
  const f: EmployeeFilter = {
    q: str(sp.q),
    unit: str(sp.unit),
    unions: (str(sp.union) ?? '').split(',').filter(Boolean),
    unionMode: str(sp.mode) === 'or' ? 'or' : 'and',
    status: (str(sp.status) as EmployeeFilter['status']) ?? 'ACTIVE',
    gender: str(sp.gender) as EmployeeFilter['gender'],
    missing: str(sp.missing) === '1',
    page: pageOf(sp.page),
  }
  const [data, units, orgs] = await Promise.all([listEmployees(actor, f), orgUnitOptions(), unionOrganizations()])
  const visibleOrgs = orgs.filter((o) => o.code !== 'DANG' || party)
  const exportQs = new URLSearchParams(Object.entries({ q: f.q, unit: f.unit, union: f.unions?.join(','), mode: f.unionMode, status: f.status, gender: f.gender, missing: f.missing ? '1' : undefined }).filter((e): e is [string, string] => !!e[1]))
  const scoped = !hasRole(actor, 'HR', 'LEADER')
  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhân viên"
        description={scoped ? 'Nhân viên trong đơn vị bạn quản lý.' : undefined}
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/api/exports/employees?${exportQs}`}>
                <Download strokeWidth={1.75} /> Xuất Excel
              </a>
            </Button>
            {isHr ? (
              <>
                <Button variant="outline" asChild>
                  <Link href="/employees/import">
                    <FileUp strokeWidth={1.75} /> Nhập từ Excel
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/employees/new">
                    <UserPlus strokeWidth={1.75} /> Thêm nhân viên
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <FilterBar>
        <SearchFilter placeholder="Tìm theo họ tên, mã NV, SĐT…" />
        <SelectFilter name="unit" label="Đơn vị" options={units.map((u) => ({ value: u.id, label: '\u00a0\u00a0'.repeat(u.depth) + u.name }))} />
        <UnionFilter orgs={visibleOrgs} />
        <SelectFilter
          name="status"
          label="Trạng thái"
          allLabel={null}
          options={[
            { value: 'ACTIVE', label: 'Đang làm việc' },
            { value: 'LEFT', label: 'Nghỉ việc' },
            { value: 'ALL', label: 'Tất cả trạng thái' },
          ]}
        />
        <SelectFilter
          name="gender"
          label="Giới tính"
          options={[
            { value: 'MALE', label: 'Nam' },
            { value: 'FEMALE', label: 'Nữ' },
          ]}
        />
        {isHr ? <SelectFilter name="missing" label="Hồ sơ" allLabel="tất cả" options={[{ value: '1', label: 'Hồ sơ thiếu trường' }]} /> : null}
      </FilterBar>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {data.total} nhân viên
      </p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH className="w-12">
                <span className="sr-only">Ảnh</span>
              </TH>
              <TH>Mã NV</TH>
              <TH>Họ tên</TH>
              <TH>Đơn vị</TH>
              <TH>Chức vụ</TH>
              <TH>SĐT</TH>
              <TH>Đoàn thể</TH>
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? (
              <EmptyRow colSpan={8}>
                {f.q || f.unit || f.unions?.length || f.gender || f.missing ? (
                  <>
                    Không có nhân viên phù hợp bộ lọc.{' '}
                    <Link className="text-primary underline" href="/employees">
                      Xóa bộ lọc
                    </Link>
                  </>
                ) : (
                  'Chưa có nhân viên.'
                )}
              </EmptyRow>
            ) : null}
            {data.rows.map((e) => (
              <TR key={e.id}>
                <TD>
                  <Avatar name={e.fullName} src={e.avatarFileId ? `/api/files/${e.avatarFileId}` : null} size={32} />
                </TD>
                <TD className="tabular-nums">{e.code}</TD>
                <TD>
                  <Link href={`/employees/${e.id}`} className="font-medium hover:underline">
                    {e.fullName}
                  </Link>
                  {isHr && e.missing ? (
                    <Badge tone="warning" className="ml-2">
                      Thiếu hồ sơ
                    </Badge>
                  ) : null}
                </TD>
                <TD>{e.orgUnit.name}</TD>
                <TD>{e.position}</TD>
                <TD className="tabular-nums">{e.phone}</TD>
                <TD>
                  <UnionChips items={e.unionCodes.map((code) => ({ code, name: orgs.find((o) => o.code === code)?.name }))} />
                </TD>
                <TD>
                  <StatusBadge entity="employee" status={e.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/employees', sp, { page: p })} />
    </div>
  )
}
