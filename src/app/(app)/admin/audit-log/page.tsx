import type { Metadata } from 'next'
import Link from 'next/link'
import { FileSpreadsheet } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { listAuditLogs, MODULE_LABEL, parseAuditFilter } from '@/server/services/audit-log'
import { PageHeader } from '@/components/layout/page-header'
import { DateFilter, FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { fmtDateTime } from '@/lib/time'

export const metadata: Metadata = { title: 'Nhật ký kiểm toán' }

function Diff({ before, after }: { before: unknown; after: unknown }) {
  if (before == null && after == null) return <span className="text-muted-foreground">—</span>
  const show = (v: unknown) => JSON.stringify(v, null, 1)
  return (
    <details className="max-w-md">
      <summary className="cursor-pointer text-xs text-primary">Xem chi tiết</summary>
      <div className="mt-1 grid gap-2 text-xs">
        {before != null ? (
          <div>
            <p className="font-medium text-muted-foreground">Trước</p>
            <pre className="max-h-48 overflow-auto rounded bg-muted p-2 whitespace-pre-wrap break-all">{show(before)}</pre>
          </div>
        ) : null}
        {after != null ? (
          <div>
            <p className="font-medium text-muted-foreground">Sau</p>
            <pre className="max-h-48 overflow-auto rounded bg-muted p-2 whitespace-pre-wrap break-all">{show(after)}</pre>
          </div>
        ) : null}
      </div>
    </details>
  )
}

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePageActor({ roles: ['ADMIN', 'HR'] })
  const sp = await searchParams
  const f = parseAuditFilter(sp)
  const data = await listAuditLogs(actor, f)
  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ q: f.q, module: f.module, entity: f.entity, from: f.from, to: f.to, ...o })) if (v !== undefined && v !== '') p.set(k, String(v))
    return p.toString()
  }
  return (
    <div className="space-y-4">
      <PageHeader
        title="Nhật ký kiểm toán"
        crumbs={[{ label: 'Quản trị' }, { label: 'Nhật ký kiểm toán' }]}
        description={hasRole(actor, 'ADMIN') ? 'Mọi thao tác tạo/sửa/xóa/duyệt, đăng nhập, xem dữ liệu nhạy cảm, xuất dữ liệu. Chỉ xem, không sửa được.' : 'Các sự kiện nghiệp vụ (hồ sơ, đoàn thể, công tác, khen thưởng, xếp loại, chấm công, xuất dữ liệu). Chỉ xem.'}
        actions={
          <Button asChild variant="outline">
            <a href={`/api/audit-log?${qs({ page: undefined })}`}>
              <FileSpreadsheet aria-hidden /> Xuất CSV
            </a>
          </Button>
        }
      >
        <FilterBar>
          <SearchFilter placeholder="Người thực hiện (tên, email)" />
          <SelectFilter name="module" label="Nhóm hành động" options={data.modules.map((m) => ({ value: m, label: MODULE_LABEL[m] ?? m }))} />
          <DateFilter name="from" label="Từ ngày" value={f.from ?? ''} />
          <DateFilter name="to" label="Đến ngày" value={f.to ?? ''} />
        </FilterBar>
      </PageHeader>
      {f.entity ? (
        <p className="text-sm">
          Đang lọc theo đối tượng <span className="font-mono">{f.entity}</span> ·{' '}
          <Link href={`/admin/audit-log?${qs({ entity: undefined, page: undefined })}`} className="text-primary hover:underline">
            Bỏ lọc
          </Link>
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Thời gian</TH>
              <TH>Người thực hiện</TH>
              <TH>Hành động</TH>
              <TH>Đối tượng</TH>
              <TH>IP</TH>
              <TH>Giá trị trước/sau</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={6}>Không có sự kiện nào khớp bộ lọc.</EmptyRow> : null}
            {data.rows.map((r) => {
              const mod = r.action.split('.')[0] ?? ''
              return (
                <TR key={r.id} className="align-top">
                  <TD className="whitespace-nowrap tabular-nums">{fmtDateTime(r.at)}</TD>
                  <TD>
                    <span className="font-medium">{r.actorName}</span>
                    {r.actorEmail ? <span className="block text-xs text-muted-foreground">{r.actorEmail}</span> : null}
                  </TD>
                  <TD>
                    <span className="block text-xs text-muted-foreground">{MODULE_LABEL[mod] ?? mod}</span>
                    <span className="font-mono text-xs">{r.action}</span>
                  </TD>
                  <TD className="text-xs">
                    <span className="text-muted-foreground">{r.entityType}</span>
                    {r.entityId ? (
                      <span className="block font-mono">
                        {r.link ? (
                          <Link href={r.link} className="text-primary hover:underline">
                            {r.entityId.length > 13 ? `${r.entityId.slice(0, 8)}…` : r.entityId}
                          </Link>
                        ) : (
                          <Link href={`/admin/audit-log?${qs({ entity: r.entityId, page: undefined })}`} className="hover:underline" title="Lọc theo đối tượng này">
                            {r.entityId.length > 13 ? `${r.entityId.slice(0, 8)}…` : r.entityId}
                          </Link>
                        )}
                      </span>
                    ) : null}
                  </TD>
                  <TD className="font-mono text-xs">{r.ip ?? '—'}</TD>
                  <TD>
                    <Diff before={r.before} after={r.after} />
                  </TD>
                </TR>
              )
            })}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => `/admin/audit-log?${qs({ page: p })}`} />
    </div>
  )
}
