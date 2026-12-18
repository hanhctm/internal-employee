import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { FileText, Pencil } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { getTrip, tripFormData } from '@/server/services/trips'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { InfoGrid } from '@/components/employees/info-grid'
import { TripForm } from '@/components/trips/trip-form'
import { TripActions } from '@/components/trips/trip-actions'
import { MemberWarnings } from '@/components/trips/member-warnings'
import { PASSPORT_TYPE_LABEL } from '@/lib/constants'
import { fmtDateKey, fmtDateTime, fmtMoney, todayKey } from '@/lib/time'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Chuyến công tác' }

const STEPS = [
  { key: 'PLANNED', label: 'Dự kiến' },
  { key: 'ONGOING', label: 'Đang công tác' },
  { key: 'RETURNED', label: 'Đã về' },
  { key: 'REPORTED', label: 'Đã báo cáo' },
] as const

export default async function TripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const actor = await requirePageActor()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  let t: Awaited<ReturnType<typeof getTrip>>
  try {
    t = await getTrip(actor, id)
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  if (!t.isStaff) redirect(`/me/trips#${t.id}`)
  const crumbs = [{ label: 'Công tác nước ngoài', href: '/trips' }, { label: t.decisionNo }]
  if (str((await searchParams).edit) === '1' && t.canEdit) {
    const data = await tripFormData(actor, t.id)
    return (
      <div className="space-y-6">
        <PageHeader title={`Sửa chuyến ${t.decisionNo}`} crumbs={[...crumbs, { label: 'Sửa' }]} />
        <TripForm data={data} />
      </div>
    )
  }
  const stepIdx = STEPS.findIndex((s) => s.key === t.status)
  const reported = t.members.filter((m) => m.reportSubmittedAt).length
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Chuyến công tác ${t.decisionNo}`}
        crumbs={crumbs}
        description={t.purpose}
        actions={
          t.canEdit ? (
            <>
              <Button variant="outline" asChild>
                <Link href={`/trips/${t.id}?edit=1`}>
                  <Pencil strokeWidth={1.75} /> Sửa
                </Link>
              </Button>
              <TripActions id={t.id} decisionNo={t.decisionNo} departOn={t.departOn} actualReturnOn={t.actualReturnOn} />
            </>
          ) : null
        }
      />
      {t.status === 'CANCELLED' ? (
        <Alert tone="neutral" title="Chuyến đã hủy">
          {t.cancelledReason}
        </Alert>
      ) : (
        <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Dòng thời gian trạng thái">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex items-center gap-2">
              <span
                aria-current={i === stepIdx ? 'step' : undefined}
                className={i < stepIdx ? 'rounded-full bg-success px-3 py-1 text-success-foreground' : i === stepIdx ? 'rounded-full bg-primary px-3 py-1 font-medium text-primary-foreground' : 'rounded-full bg-muted px-3 py-1 text-muted-foreground'}
              >
                {s.label}
              </span>
              {i < STEPS.length - 1 ? <span className="text-muted-foreground" aria-hidden>→</span> : null}
            </li>
          ))}
          {t.displayStatus === 'OVERDUE' ? <StatusBadge entity="trip" status="OVERDUE" /> : null}
        </ol>
      )}
      <Card className="space-y-4 p-5">
        <CardTitle>Thông tin chuyến</CardTitle>
        <InfoGrid
          items={[
            { label: 'Số / ngày quyết định', value: `${t.decisionNo} — ${fmtDateKey(t.decisionDate)}` },
            {
              label: 'File quyết định',
              value: t.decisionFile ? (
                <a href={`/api/files/${t.decisionFile.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  <FileText className="size-4" strokeWidth={1.75} aria-hidden /> {t.decisionFile.name}
                </a>
              ) : null,
            },
            { label: 'Quốc gia', value: t.countries.map((c) => c.nameVi).join(', ') },
            { label: 'Thành phố', value: t.cities },
            { label: 'Đơn vị mời / đối tác', value: t.hostOrganization },
            { label: 'Ngày đi – về dự kiến', value: `${fmtDateKey(t.departOn)} – ${fmtDateKey(t.returnOn)}` },
            { label: 'Ngày về thực tế', value: t.actualReturnOn ? fmtDateKey(t.actualReturnOn) : null },
            { label: 'Hạn nộp báo cáo', value: t.status === 'CANCELLED' ? null : fmtDateKey(t.reportDueOn) },
            { label: 'Nguồn kinh phí', value: t.fundingSource },
            { label: 'Kinh phí dự kiến', value: t.estimatedCost != null ? fmtMoney(t.estimatedCost) : null },
            { label: 'Người tạo', value: t.createdBy ? `${t.createdBy} — ${fmtDateTime(t.createdAt)}` : null },
          ]}
        />
      </Card>
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Người đi ({t.members.length})</CardTitle>
          {t.status === 'RETURNED' || t.status === 'REPORTED' ? (
            <span className="text-sm text-muted-foreground">
              Đã nộp báo cáo: {reported}/{t.members.length}
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <Table>
            <THead>
              <TR>
                <TH>Nhân viên</TH>
                <TH>Đơn vị</TH>
                <TH>Hộ chiếu</TH>
                <TH>Báo cáo</TH>
                <TH className="min-w-60">Cảnh báo</TH>
              </TR>
            </THead>
            <TBody>
              {t.members.map((m) => (
                <TR key={m.employee.id}>
                  <TD>
                    <Link href={`/employees/${m.employee.id}?tab=trips`} className="font-medium text-primary hover:underline">
                      {m.employee.fullName}
                    </Link>{' '}
                    {m.isLeader ? <Badge tone="info">Trưởng đoàn</Badge> : null}
                    <div className="text-xs text-muted-foreground">
                      {m.employee.code}
                      {m.employee.position ? ` · ${m.employee.position}` : ''}
                    </div>
                  </TD>
                  <TD>{m.employee.orgUnit.name}</TD>
                  <TD className="whitespace-nowrap">
                    {m.passport ? (
                      <>
                        {m.passport.masked} <span className="text-xs text-muted-foreground">({PASSPORT_TYPE_LABEL[m.passport.type]}, hết hạn {fmtDateKey(m.passport.expiresOn)})</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </TD>
                  <TD>
                    {m.reportSubmittedAt ? (
                      <div className="space-y-1">
                        <Badge tone="success">Đã nộp {fmtDateTime(m.reportSubmittedAt)}</Badge>
                        {m.reportFile ? (
                          <a href={`/api/files/${m.reportFile.id}`} target="_blank" rel="noreferrer" className="block text-xs text-primary hover:underline">
                            {m.reportFile.name}
                          </a>
                        ) : null}
                        {m.reportSummary ? <p className="max-w-80 text-xs text-muted-foreground">{m.reportSummary}</p> : null}
                      </div>
                    ) : t.status === 'RETURNED' ? (
                      <Badge tone={t.reportDueOn < todayKey() ? 'danger' : 'warning'}>Chưa nộp</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TD>
                  <TD>{m.warnings.length ? <MemberWarnings items={m.warnings} name={m.employee.fullName} /> : <span className="text-muted-foreground">—</span>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      </Card>
    </div>
  )
}
