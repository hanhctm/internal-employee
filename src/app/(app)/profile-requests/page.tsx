import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { listProfileRequests } from '@/server/services/profile-requests'
import { PageHeader } from '@/components/layout/page-header'
import { LinkTabs } from '@/components/ui/tabs'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Pagination } from '@/components/ui/pagination'
import { StatusBadge } from '@/components/status-badge'
import { RequestReviewDrawer } from '@/components/employees/request-review'
import { CHANGE_GROUP_LABEL } from '@/lib/constants'
import { fmtDateTime, fmtRelative } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Yêu cầu thay đổi hồ sơ' }

const TABS = [
  { key: 'PENDING', label: 'Chờ duyệt' },
  { key: 'APPROVED', label: 'Đã duyệt' },
  { key: 'REJECTED', label: 'Từ chối' },
  { key: 'CANCELLED', label: 'Đã hủy' },
]

export default async function ProfileRequestsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR'] })
  const sp = await searchParams
  const data = await listProfileRequests(actor, { status: str(sp.status), page: pageOf(sp.page) })
  return (
    <div className="space-y-6">
      <PageHeader title="Yêu cầu thay đổi hồ sơ" description="Nhân viên đề nghị đổi CCCD, địa chỉ thường trú, thân nhân. Duyệt sẽ ghi vào hồ sơ và gửi mail cho nhân viên." />
      <LinkTabs active={data.status} tabs={TABS.map((t) => ({ ...t, href: `/profile-requests?status=${t.key}`, count: t.key === 'PENDING' && data.status === 'PENDING' ? data.total : undefined }))} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Nhân viên</TH>
              <TH>Đơn vị</TH>
              <TH>Nội dung</TH>
              <TH>Minh chứng</TH>
              <TH>Gửi lúc</TH>
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={6}>{data.status === 'PENDING' ? 'Không có đề nghị nào chờ duyệt.' : 'Không có dữ liệu.'}</EmptyRow> : null}
            {data.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={hrefWith('/profile-requests', sp, { id: r.id })} scroll={false} className="font-medium text-primary hover:underline">
                    {r.employee.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground tabular-nums">{r.employee.code}</p>
                </TD>
                <TD>{r.employee.orgUnit.name}</TD>
                <TD>{CHANGE_GROUP_LABEL[r.changeGroup]}</TD>
                <TD>{r.evidenceFileIds.length ? `${r.evidenceFileIds.length} file` : '—'}</TD>
                <TD title={fmtDateTime(r.createdAt)}>{fmtRelative(r.createdAt)}</TD>
                <TD>
                  <StatusBadge entity="request" status={r.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/profile-requests', sp, { page: p })} />
      <RequestReviewDrawer />
    </div>
  )
}
