import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { listOutbox } from '@/server/services/email-admin'
import { EMAIL_TEMPLATES } from '@/server/email/catalog'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { Pagination } from '@/components/ui/pagination'
import { StatCard } from '@/components/ui/card'
import { RetryEmailButton } from '@/components/admin/email-template-editor'
import { fmtDateTime } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Nhật ký mail' }

const NAME = new Map(EMAIL_TEMPLATES.map((t) => [t.code, t.name]))

export default async function EmailOutboxPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['ADMIN'] })
  const sp = await searchParams
  const data = await listOutbox(actor, { status: str(sp.status), template: str(sp.template), q: str(sp.q), page: pageOf(sp.page) })
  return (
    <div className="space-y-6">
      <PageHeader title="Nhật ký mail" crumbs={[{ label: 'Quản trị' }, { label: 'Nhật ký mail' }]} description="Mail gửi lỗi được thử lại sau 1, 5 và 30 phút; sau đó chuyển Lỗi và cần gửi lại thủ công." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Đang chờ gửi" value={data.counts.PENDING ?? 0} href="/admin/email-outbox?status=PENDING" />
        <StatCard label="Đã gửi" value={data.counts.SENT ?? 0} href="/admin/email-outbox?status=SENT" />
        <StatCard label="Lỗi" value={data.counts.FAILED ?? 0} href="/admin/email-outbox?status=FAILED" />
      </div>
      <FilterBar>
        <SearchFilter placeholder="Email người nhận (chính xác)…" />
        <SelectFilter
          name="status"
          label="Trạng thái"
          options={[
            { value: 'PENDING', label: 'Đang chờ' },
            { value: 'SENT', label: 'Đã gửi' },
            { value: 'FAILED', label: 'Lỗi' },
          ]}
        />
        <SelectFilter name="template" label="Mẫu" options={EMAIL_TEMPLATES.map((t) => ({ value: t.code, label: t.name }))} />
      </FilterBar>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Thời gian</TH>
              <TH>Mẫu</TH>
              <TH>Người nhận</TH>
              <TH>Trạng thái</TH>
              <TH className="text-right">Số lần</TH>
              <TH>Lỗi gần nhất</TH>
              <TH className="w-24" />
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={7}>Không có mail phù hợp bộ lọc.</EmptyRow> : null}
            {data.rows.map((r) => (
              <TR key={r.id}>
                <TD className="text-sm tabular-nums">{fmtDateTime(r.sentAt ?? r.createdAt)}</TD>
                <TD className="text-sm">{NAME.get(r.templateCode as never) ?? r.templateCode}</TD>
                <TD className="max-w-60 truncate text-sm">{r.toAddresses.join(', ')}</TD>
                <TD>
                  <StatusBadge entity="outbox" status={r.status} />
                </TD>
                <TD className="text-right tabular-nums">{r.attempts}</TD>
                <TD className="max-w-72 truncate text-xs text-muted-foreground" title={r.lastError ?? ''}>
                  {r.lastError ?? '—'}
                </TD>
                <TD>{r.status !== 'SENT' ? <RetryEmailButton id={r.id} /> : null}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/admin/email-outbox', sp, { page: p })} />
    </div>
  )
}
