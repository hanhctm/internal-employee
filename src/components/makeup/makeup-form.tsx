'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { StatusBadge } from '@/components/status-badge'
import { useAction } from '@/components/use-action'
import { saveMakeupAction } from '@/server/actions/makeup'
import { MAKEUP_EXTRA_KIND } from '@/lib/schemas/makeup'
import { addDaysKey, fmtDateKey, fmtWeekdayDate } from '@/lib/time'
import { cn } from '@/lib/utils'

type Late = { id: string; workDateKey: string; minutesLate: number; status: string }
type Extra = { date: string; kind: 'ABSENT' | 'EARLY_LEAVE'; minutes: string }
type Session = { date: string; start: string; end: string }
export type MakeupInitial = {
  id?: string
  lateIds: string[]
  extras: Extra[]
  sessions: Session[]
  workDescription: string
  planFile: UploadedFile | null
}

const toMin = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : NaN)
const sessionMinutes = (s: Session) => {
  const m = toMin(s.end) - toMin(s.start)
  return Number.isFinite(m) && m > 0 ? m : 0
}
const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}` : `${m} phút`)

/** Đăng ký / sửa công bù — 2 bước (App Flow 4): cần bù gì → kế hoạch làm bù. */
export function MakeupForm({ lates, initial, withinDays, today, maxFileMb }: { lates: Late[]; initial: MakeupInitial; withinDays: number; today: string; maxFileMb: number }) {
  const router = useRouter()
  const act = useAction()
  const [step, setStep] = React.useState<1 | 2>(1)
  const [lateIds, setLateIds] = React.useState<Set<string>>(new Set(initial.lateIds))
  const [extras, setExtras] = React.useState<Extra[]>(initial.extras)
  const [sessions, setSessions] = React.useState<Session[]>(initial.sessions.length ? initial.sessions : [{ date: '', start: '', end: '' }])
  const [desc, setDesc] = React.useState(initial.workDescription)
  const [planFile, setPlanFile] = React.useState<UploadedFile | null>(initial.planFile)
  const e = act.errors

  const required =
    lates.filter((l) => lateIds.has(l.id)).reduce((a, l) => a + l.minutesLate, 0) + extras.reduce((a, x) => a + (Number(x.minutes) > 0 ? Number(x.minutes) : 0), 0)
  const planned = sessions.reduce((a, s) => a + sessionMinutes(s), 0)
  const shortfall = Math.max(0, required - planned)

  const toggle = (id: string) =>
    setLateIds((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const setExtra = (i: number, patch: Partial<Extra>) => setExtras((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const setSession = (i: number, patch: Partial<Session>) => setSessions((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const submit = () => {
    if (!planFile) {
      act.setErrors({ planFileId: 'Đính kèm file kế hoạch (PDF, DOCX, XLSX).' })
      toast.error('Đính kèm file kế hoạch làm bù.')
      return
    }
    act.run(
      () =>
        saveMakeupAction({
          id: initial.id,
          lateIds: [...lateIds],
          extras: extras.map((x) => ({ ...x, minutes: Number(x.minutes) })),
          sessions,
          workDescription: desc,
          planFileId: planFile.id,
        }),
      {
        onOk: (r) => {
          toast.success(initial.id ? 'Đã gửi lại đăng ký công bù.' : 'Đã gửi đăng ký công bù. Quản lý sẽ duyệt và bạn nhận được email kết quả.')
          router.push(`/me/makeup/${r.id}`)
          router.refresh()
        },
      },
    )
  }
  // Lỗi của bước 1 trả về từ máy chủ → quay lại bước 1
  React.useEffect(() => {
    if (Object.keys(e).some((k) => k.startsWith('extras') || k === 'lateIds')) queueMicrotask(() => setStep(1))
  }, [e])

  const minDate = today
  const maxDate = (() => {
    const dates = [...lates.filter((l) => lateIds.has(l.id)).map((l) => l.workDateKey), ...extras.map((x) => x.date).filter(Boolean)].sort()
    return dates[0] ? addDaysKey(dates[0], withinDays) : undefined
  })()

  return (
    <div className="space-y-5">
      <ol className="flex items-center gap-2 text-sm" aria-label="Các bước">
        {(['Cần bù gì', 'Kế hoạch làm bù'] as const).map((label, i) => (
          <li key={label} className="flex items-center gap-2">
            {i > 0 ? <span className="h-px w-6 bg-border" aria-hidden /> : null}
            <span
              className={cn('flex size-6 items-center justify-center rounded-full border text-xs font-semibold', step === i + 1 ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground')}
              aria-current={step === i + 1 ? 'step' : undefined}
            >
              {i + 1}
            </span>
            <span className={cn(step === i + 1 ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <section className="space-y-5" aria-labelledby="mk-step1">
          <h2 id="mk-step1" className="sr-only">
            Bước 1 — Cần bù gì
          </h2>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Lượt đi trễ chưa được chấp nhận ({withinDays} ngày gần nhất)</legend>
            {lates.length === 0 ? <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">Không có lượt trễ nào cần bù.</p> : null}
            {lates.map((l) => (
              <label
                key={l.id}
                className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm', lateIds.has(l.id) ? 'border-primary bg-accent' : 'border-border')}
              >
                <Checkbox checked={lateIds.has(l.id)} onChange={() => toggle(l.id)} />
                <span className="flex-1">
                  <span className="font-medium">{fmtWeekdayDate(l.workDateKey)}</span>
                  <span className="text-muted-foreground"> · trễ {l.minutesLate} phút</span>
                </span>
                <StatusBadge entity="late" status={l.status} />
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-medium">Ngày vắng / về sớm cần bù</legend>
            {extras.map((x, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-md border border-border p-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end">
                <Field label="Ngày" htmlFor={`mk-x-date-${i}`} required error={e[`extras.${i}.date`]} className="col-span-2 sm:col-span-1">
                  <Input id={`mk-x-date-${i}`} type="date" value={x.date} max={today} min={addDaysKey(today, -withinDays)} onChange={(ev) => setExtra(i, { date: ev.target.value })} />
                </Field>
                <Field label="Loại" htmlFor={`mk-x-kind-${i}`}>
                  <NativeSelect id={`mk-x-kind-${i}`} value={x.kind} onChange={(ev) => setExtra(i, { kind: ev.target.value as Extra['kind'] })}>
                    {Object.entries(MAKEUP_EXTRA_KIND).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Số phút" htmlFor={`mk-x-min-${i}`} required error={e[`extras.${i}.minutes`]}>
                  <Input id={`mk-x-min-${i}`} type="number" inputMode="numeric" min={1} max={600} value={x.minutes} onChange={(ev) => setExtra(i, { minutes: ev.target.value })} />
                </Field>
                <Button type="button" variant="ghost" size="icon" className="col-span-2 justify-self-end sm:col-span-1" aria-label={`Xóa dòng ${i + 1}`} onClick={() => setExtras((xs) => xs.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setExtras((xs) => [...xs, { date: '', kind: 'ABSENT', minutes: '480' }])}>
              <Plus className="size-4" aria-hidden /> Thêm ngày vắng / về sớm
            </Button>
          </fieldset>

          <div className="flex flex-col gap-3 rounded-md bg-muted p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span>
              Tổng cần bù: <span className="font-semibold tabular-nums">{fmtMinutes(required)}</span>
            </span>
            <Button type="button" onClick={() => setStep(2)} disabled={required <= 0 || extras.some((x) => !x.date || !(Number(x.minutes) > 0))}>
              Tiếp tục
            </Button>
          </div>
        </section>
      ) : (
        <section className="space-y-5" aria-labelledby="mk-step2">
          <h2 id="mk-step2" className="sr-only">
            Bước 2 — Kế hoạch làm bù
          </h2>
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-medium">Buổi làm bù</legend>
            <p className="text-xs text-muted-foreground">
              Ngoài giờ ca thường, từ hôm nay{maxDate ? ` đến ${fmtDateKey(maxDate)}` : ''} (trong {withinDays} ngày kể từ ngày cần bù).
            </p>
            {sessions.map((s, i) => (
              <div key={i} className={cn('space-y-2 rounded-md border p-3', e[`sessions.${i}`] ? 'border-destructive' : 'border-border')}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_120px_120px_auto] sm:items-end">
                  <Field label={`Buổi ${i + 1} — ngày`} htmlFor={`mk-s-date-${i}`} required className="col-span-2 sm:col-span-1">
                    <Input id={`mk-s-date-${i}`} type="date" min={minDate} max={maxDate} value={s.date} onChange={(ev) => setSession(i, { date: ev.target.value })} aria-invalid={!!e[`sessions.${i}`]} />
                  </Field>
                  <Field label="Từ giờ" htmlFor={`mk-s-start-${i}`} required>
                    <Input id={`mk-s-start-${i}`} type="time" value={s.start} onChange={(ev) => setSession(i, { start: ev.target.value })} />
                  </Field>
                  <Field label="Đến giờ" htmlFor={`mk-s-end-${i}`} required>
                    <Input id={`mk-s-end-${i}`} type="time" value={s.end} onChange={(ev) => setSession(i, { end: ev.target.value })} />
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-span-2 justify-self-end sm:col-span-1"
                    aria-label={`Xóa buổi ${i + 1}`}
                    disabled={sessions.length === 1}
                    onClick={() => setSessions((xs) => xs.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {s.date ? fmtWeekdayDate(s.date) : 'Chưa chọn ngày'} · {fmtMinutes(sessionMinutes(s))}
                </p>
                {e[`sessions.${i}`] ? (
                  <p className="text-xs text-destructive" role="alert">
                    {e[`sessions.${i}`]}
                  </p>
                ) : null}
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setSessions((xs) => [...xs, { date: xs.at(-1)?.date ?? '', start: '', end: '' }])} disabled={sessions.length >= 20}>
              <Plus className="size-4" aria-hidden /> Thêm buổi
            </Button>
          </fieldset>

          <div className={cn('rounded-md p-3 text-sm', shortfall ? 'bg-warning text-warning-foreground' : 'bg-success text-success-foreground')} role="status" aria-live="polite">
            Đăng ký <span className="font-semibold tabular-nums">{fmtMinutes(planned)}</span> / cần bù <span className="font-semibold tabular-nums">{fmtMinutes(required)}</span>
            {shortfall ? ` — còn thiếu ${fmtMinutes(shortfall)}.` : ' — đủ.'}
          </div>
          {e.sessions ? <Alert tone="danger">{e.sessions}</Alert> : null}

          <Field label="Nội dung công việc" htmlFor="mk-desc" required error={e.workDescription} hint="Việc sẽ làm trong các buổi bù, tối thiểu 10 ký tự.">
            <Textarea id="mk-desc" rows={4} value={desc} onChange={(ev) => setDesc(ev.target.value)} maxLength={2000} />
          </Field>
          <Field label="File kế hoạch" htmlFor="mk-file" required error={e.planFileId} hint={`PDF, DOCX hoặc XLSX, tối đa ${maxFileMb} MB.`}>
            <FileDropzone id="mk-file" category="makeup-plan" value={planFile} onChange={setPlanFile} invalid={!!e.planFileId} maxMb={maxFileMb} />
          </Field>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button type="button" variant="outline" onClick={() => setStep(1)} disabled={act.pending}>
              Quay lại
            </Button>
            <Button type="button" onClick={submit} loading={act.pending} disabled={shortfall > 0 || required <= 0}>
              {initial.id ? 'Gửi lại' : 'Gửi duyệt'}
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
