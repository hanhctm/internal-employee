import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { employeesWithoutAccount, listUsers, unionOrganizations } from '@/server/services/accounts'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Pagination } from '@/components/ui/pagination'
import { CreateUserDialog, UserRowActions } from '@/components/admin/user-dialogs'
import { ROLE_LABEL, PERMISSION_LABEL } from '@/lib/constants'
import { fmtDateTime } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Tài khoản & phân quyền' }

export default async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['ADMIN', 'HR'] })
  const sp = await searchParams
  const isAdmin = hasRole(actor, 'ADMIN')
  const status = str(sp.status) as 'active' | 'locked' | 'pending' | undefined
  const [data, employees, orgs] = await Promise.all([
    listUsers(actor, { q: str(sp.q), role: str(sp.role), status, page: pageOf(sp.page) }),
    employeesWithoutAccount(actor),
    unionOrganizations(),
  ])
  const now = new Date()
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tài khoản & phân quyền"
        crumbs={[{ label: 'Quản trị' }, { label: 'Tài khoản' }]}
        description={isAdmin ? 'Tạo tài khoản, gán vai trò và quyền xem dữ liệu nhạy cảm.' : 'Cán bộ Nhân sự tạo được tài khoản nhân viên và gửi lại mail kích hoạt.'}
        actions={<CreateUserDialog employees={employees.map((e) => ({ id: e.id, code: e.code, fullName: e.fullName, emailWork: e.emailWork, unit: e.orgUnit.name }))} isAdmin={isAdmin} />}
      />
      <FilterBar>
        <SearchFilter placeholder="Tìm theo email, họ tên, mã NV…" />
        <SelectFilter name="role" label="Vai trò" options={(['HR', 'LEADER', 'ADMIN'] as const).map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
        <SelectFilter
          name="status"
          label="Trạng thái"
          options={[
            { value: 'active', label: 'Đang hoạt động' },
            { value: 'pending', label: 'Chưa kích hoạt' },
            { value: 'locked', label: 'Đã khóa' },
          ]}
        />
      </FilterBar>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Người dùng</TH>
              <TH>Hồ sơ</TH>
              <TH>Vai trò</TH>
              <TH>Quyền bổ sung</TH>
              <TH>Trạng thái</TH>
              <TH>Đăng nhập gần nhất</TH>
              <TH className="w-12">
                <span className="sr-only">Thao tác</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={7}>Không có tài khoản phù hợp bộ lọc.</EmptyRow> : null}
            {data.rows.map((u) => (
              <TR key={u.id}>
                <TD>
                  <p className="font-medium">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </TD>
                <TD className="text-sm">{u.employee ? `${u.employee.code} · ${u.employee.unit}` : <span className="text-muted-foreground">—</span>}</TD>
                <TD>
                  <div className="flex flex-wrap gap-1">
                    {u.employee ? <Badge tone="neutral">{ROLE_LABEL.EMPLOYEE}</Badge> : null}
                    {u.roles.map((r) => (
                      <Badge key={r} tone="primary">
                        {ROLE_LABEL[r]}
                      </Badge>
                    ))}
                  </div>
                </TD>
                <TD className="text-xs">
                  {u.permissions.length === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    u.permissions.map((p) => (
                      <p key={p.id} title={p.reason}>
                        {PERMISSION_LABEL[p.permission]}
                        {p.organization ? ` · ${p.organization}` : ''}
                      </p>
                    ))
                  )}
                </TD>
                <TD>
                  {!u.isActive ? (
                    <Badge tone="danger">Đã khóa</Badge>
                  ) : !u.activated ? (
                    <Badge tone="warning">Chưa kích hoạt</Badge>
                  ) : u.lockedUntil && u.lockedUntil > now ? (
                    <Badge tone="warning">Tạm khóa 15 phút</Badge>
                  ) : (
                    <Badge tone="success">Hoạt động</Badge>
                  )}
                </TD>
                <TD className="text-sm text-muted-foreground tabular-nums">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—'}</TD>
                <TD>
                  <UserRowActions
                    user={{ id: u.id, name: u.name, email: u.email, roles: u.roles, permissions: u.permissions, isActive: u.isActive, activated: u.activated }}
                    isAdmin={isAdmin}
                    orgs={orgs}
                    isSelf={u.id === actor.userId}
                  />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/admin/users', sp, { page: p })} />
    </div>
  )
}
