import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { listImports, listMappings } from '@/server/services/attendance-import'
import { PageHeader } from '@/components/layout/page-header'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Pagination } from '@/components/ui/pagination'
import { StatusBadge } from '@/components/status-badge'
import { AttendanceImportDialog } from '@/components/attendance/import-dialog'
import { dateKeyOfDbDate, fmtDateKey, fmtDateTime, fmtNumber } from '@/lib/time'
import { hrefWith, pageOf, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Nhập chấm công' }

export default async function ImportsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR'] })
  const sp = await searchParams
  const [data, mappings] = await Promise.all([listImports(actor, pageOf(sp.page)), listMappings()])
  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhập chấm công"
        description="Nhập file từ máy chấm công. Hệ thống tự tính đi trễ và gửi mail giải trình; nhập lại cùng file không tạo bản ghi hay mail trùng."
        actions={<AttendanceImportDialog mappings={mappings} />}
      />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Ngày nhập</TH>
              <TH>Người nhập</TH>
              <TH>File</TH>
              <TH>Khoảng ngày dữ liệu</TH>
              <TH className="text-right">Số dòng</TH>
              <TH className="text-right">Lượt trễ mới</TH>
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={7}>Chưa có lần nhập nào.</EmptyRow> : null}
            {data.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={`/attendance/imports/${r.id}`} className="font-medium text-primary hover:underline">
                    {fmtDateTime(r.createdAt)}
                  </Link>
                </TD>
                <TD>{r.createdByName}</TD>
                <TD className="max-w-56 truncate">{r.file?.originalName ?? 'Dữ liệu có sẵn'}</TD>
                <TD className="tabular-nums">{r.dateFrom && r.dateTo ? `${fmtDateKey(dateKeyOfDbDate(r.dateFrom))} – ${fmtDateKey(dateKeyOfDbDate(r.dateTo))}` : '—'}</TD>
                <TD className="text-right tabular-nums">{r.stats?.rows != null ? fmtNumber(r.stats.rows) : '—'}</TD>
                <TD className="text-right tabular-nums">{r.stats?.newLateIncidents != null ? fmtNumber(r.stats.newLateIncidents) : '—'}</TD>
                <TD>
                  <StatusBadge entity="import" status={r.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/attendance/imports', sp, { page: p })} />
    </div>
  )
}
