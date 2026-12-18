import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePageActor } from '@/server/auth'
import { NotFoundError } from '@/server/actor'
import { employeesWithoutCode, getImport } from '@/server/services/attendance-import'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { StatusBadge } from '@/components/status-badge'
import { AssignCode, ImportPoller, RetryImportButton } from '@/components/attendance/import-status'
import { fmtDateKey, fmtDateTime, fmtNumber } from '@/lib/time'

export const metadata: Metadata = { title: 'Lô nhập chấm công' }

const STEPS = ['QUEUED', 'PROCESSING', 'DONE'] as const

export default async function ImportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageActor({ roles: ['HR'] })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  let r: Awaited<ReturnType<typeof getImport>>
  try {
    r = await getImport(actor, id)
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    throw e
  }
  const s = r.stats ?? {}
  const unmatched = s.unmatchedCodes ?? []
  const free = unmatched.length && r.status === 'DONE' ? await employeesWithoutCode() : []
  const step = r.status === 'FAILED' ? 2 : STEPS.indexOf(r.status as (typeof STEPS)[number])
  const facts: [string, number | undefined][] = [
    ['Số dòng trong file', s.rows],
    ['Bản ghi chấm công mới', s.inserted],
    ['Bỏ qua (trùng)', s.duplicates],
    ['Dòng lỗi', s.errors],
    ['Dòng có mã không khớp', s.unmatchedRows],
    ['Nhân viên được tính lại', s.employees],
    ['Lượt trễ mới', s.newLateIncidents],
    ['Mail giải trình đã xếp hàng', s.emailsQueued],
    ['Lượt trễ được hủy', s.cancelledIncidents],
    ['Buổi công bù đã đối chiếu', s.makeupReconciled],
  ]
  return (
    <div className="space-y-6">
      <ImportPoller id={r.id} status={r.status} />
      <PageHeader
        title={`Lô nhập ${fmtDateTime(r.createdAt)}`}
        crumbs={[{ label: 'Nhập chấm công', href: '/attendance/imports' }, { label: 'Chi tiết lô' }]}
        description={`${r.fileName ?? 'Dữ liệu có sẵn'} · ${r.createdByName}${r.mappingName ? ` · mẫu “${r.mappingName}”` : ''}${r.dateFrom && r.dateTo ? ` · ${fmtDateKey(r.dateFrom)} – ${fmtDateKey(r.dateTo)}` : ''}`}
        actions={r.status === 'FAILED' ? <RetryImportButton id={r.id} /> : null}
      />
      <Card>
        <div className="flex items-center justify-between gap-3">
          <StatusBadge entity="import" status={r.status} />
          {r.finishedAt ? <span className="text-sm text-muted-foreground">Xong lúc {fmtDateTime(r.finishedAt)}</span> : <span className="text-sm text-muted-foreground">Trang tự cập nhật mỗi 3 giây…</span>}
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={2} aria-valuenow={step} aria-label="Tiến độ xử lý">
          <div className={r.status === 'FAILED' ? 'h-full bg-danger-foreground' : 'h-full bg-primary transition-all'} style={{ width: `${((step + 1) / 3) * 100}%` }} />
        </div>
        <ol className="mt-2 flex justify-between text-xs text-muted-foreground">
          <li>Đang chờ</li>
          <li>Đang xử lý</li>
          <li>{r.status === 'FAILED' ? 'Lỗi' : 'Xong'}</li>
        </ol>
      </Card>
      {r.status === 'FAILED' ? <Alert tone="danger" title="Xử lý lô bị lỗi">{r.error}</Alert> : null}
      {r.status === 'DONE' ? (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {facts.map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border bg-card p-3">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{v != null ? fmtNumber(v) : '—'}</dd>
              </div>
            ))}
          </dl>
          {s.beforeTrackingStart ? <Alert tone="warning">{fmtNumber(s.beforeTrackingStart)} lần chấm trước ngày bắt đầu tính đi trễ được lưu nhưng không tạo lượt trễ.</Alert> : null}
          {s.warnings?.length ? (
            <Alert tone="warning" title="Cần HR xem xét">
              <ul className="list-disc pl-4">
                {s.warnings.slice(0, 20).map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
          {s.errorRows?.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Dòng lỗi ({fmtNumber(s.errors ?? 0)})</CardTitle>
              </CardHeader>
              <ul className="space-y-1 text-sm">
                {s.errorRows.slice(0, 50).map((e) => (
                  <li key={e.row}>
                    Dòng {e.row}
                    {e.code ? ` (${e.code})` : ''}: {e.message}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {unmatched.length ? (
            <Card className="space-y-4">
              <CardHeader className="mb-0">
                <CardTitle>Mã chấm công không khớp ({unmatched.length})</CardTitle>
              </CardHeader>
              <p className="text-sm text-muted-foreground">Gán mã cho nhân viên rồi nhập lại file: các lần chấm đã có được bỏ qua, chỉ dữ liệu của mã vừa gán được thêm.</p>
              {unmatched.slice(0, 30).map((c) => (
                <AssignCode key={c} code={c} employees={free} />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
