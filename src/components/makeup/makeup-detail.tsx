import { FileText } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import { fmtDateKey, fmtDateTime, fmtWeekdayDate } from '@/lib/time'
import { cn } from '@/lib/utils'

export type MakeupDetailData = {
  status: string
  requiredMinutes: number
  plannedMinutes: number
  actualTotal: number
  workDescription: string
  decisionNote: string | null
  decidedAt: Date | null
  deciderName: string | null
  createdAt: Date
  approver: { fullName: string }
  planFile: { id: string; name: string; size: number } | null
  targets: { id: string; dateKey: string; minutes: number; kind: string; kindLabel: string; lateIncidentId: string | null; lateIncident: { status: string } | null }[]
  sessions: { id: string; dateKey: string; start: string; end: string; plannedMinutes: number | null; actualMinutes: number | null; reconciledAt: Date | null }[]
}

const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}′`)

/** Chi tiết đăng ký công bù — dùng chung cho trang của nhân viên và drawer duyệt. */
export function MakeupDetail({ d, ownerView }: { d: MakeupDetailData; ownerView?: boolean }) {
  const reconciled = d.sessions.some((s) => s.reconciledAt)
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-3 gap-3 rounded-md border border-border p-3">
        <div>
          <dt className="text-xs text-muted-foreground">Cần bù</dt>
          <dd className="font-semibold tabular-nums">{d.requiredMinutes} phút</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Đăng ký</dt>
          <dd className="font-semibold tabular-nums">{d.plannedMinutes} phút</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Thực tế</dt>
          <dd className={cn('font-semibold tabular-nums', reconciled && d.actualTotal < d.requiredMinutes && 'text-danger-foreground')}>{reconciled ? `${d.actualTotal} phút` : '—'}</dd>
        </div>
      </dl>

      <section className="space-y-2">
        <h3 className="font-medium">Cần bù</h3>
        {d.targets.length === 0 ? <p className="text-muted-foreground">Đã giải phóng các lượt trễ (đăng ký không còn hiệu lực).</p> : null}
        <ul className="divide-y divide-border rounded-md border border-border">
          {d.targets.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span>
                {fmtWeekdayDate(t.dateKey)} · {t.kindLabel} <span className="tabular-nums text-muted-foreground">{t.minutes} phút</span>
              </span>
              {t.lateIncident ? <StatusBadge entity="late" status={t.lateIncident.status} /> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="font-medium">Buổi làm bù</h3>
        {d.sessions.length === 0 ? <p className="text-muted-foreground">Không còn buổi bù (đăng ký đã hủy hoặc bị từ chối).</p> : null}
        <ul className="divide-y divide-border rounded-md border border-border">
          {d.sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                {fmtWeekdayDate(s.dateKey)} · <span className="tabular-nums">{s.start}–{s.end}</span>
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {s.reconciledAt ? `thực tế ${fmtMin(s.actualMinutes ?? 0)} / ${fmtMin(s.plannedMinutes ?? 0)}` : `${fmtMin(s.plannedMinutes ?? 0)} · chưa đối chiếu`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="font-medium">Nội dung công việc</h3>
        <p className="rounded-md bg-muted p-3 whitespace-pre-wrap">{d.workDescription}</p>
        {d.planFile ? (
          <a href={`/api/files/${d.planFile.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border border-border p-3 text-primary hover:underline">
            <FileText className="size-4" aria-hidden /> {d.planFile.name}
          </a>
        ) : null}
      </section>

      <p className="text-xs text-muted-foreground">
        Gửi lúc {fmtDateTime(d.createdAt)}
        {ownerView ? ` · người duyệt: ${d.approver.fullName}` : ''}
      </p>
      {d.decisionNote || d.decidedAt ? (
        <div className="rounded-md bg-muted p-3">
          <p className="text-xs text-muted-foreground">
            {d.deciderName ?? 'Quản lý'} {d.decidedAt ? `· ${fmtDateTime(d.decidedAt)}` : ''}
          </p>
          {d.decisionNote ? <p className="mt-1 whitespace-pre-wrap">{d.decisionNote}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

export function MonthLates({ rows, name, highlight }: { rows: { id: string; workDateKey: string; minutesLate: number; status: string }[]; name: string; highlight: Set<string> }) {
  if (!rows.length) return null
  return (
    <section className="space-y-2 text-sm">
      <h3 className="font-medium">Lượt trễ tháng này của {name}</h3>
      <ul className="divide-y divide-border rounded-md border border-border">
        {rows.map((m) => (
          <li key={m.id} className={cn('flex items-center justify-between gap-2 px-3 py-2', highlight.has(m.id) && 'bg-accent')}>
            <span className="tabular-nums">
              {fmtDateKey(m.workDateKey)} · {m.minutesLate} phút
            </span>
            <StatusBadge entity="late" status={m.status} />
          </li>
        ))}
      </ul>
    </section>
  )
}
