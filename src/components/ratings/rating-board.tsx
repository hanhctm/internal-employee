'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert } from '@/components/ui/alert'
import { Input, Textarea, Checkbox } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Tooltip } from '@/components/ui/tooltip'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GradeBadge, StatusBadge } from '@/components/status-badge'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { useAction } from '@/components/use-action'
import { isValidRating, type Grade } from '@/server/rules/rating'
import type { ratingBoard } from '@/server/services/ratings'
import {
  applySuggestionsAction,
  closePeriodAction,
  reassignRaterAction,
  remindRatersAction,
  reopenPeriodAction,
  setRatingAction,
  submitRatingsAction,
} from '@/server/actions/ratings'
import { dateKeyOf, fmtMonth } from '@/lib/time'
import { cn } from '@/lib/utils'

type Board = Awaited<ReturnType<typeof ratingBoard>>
type Group = Board['groups'][number]
type Row = Group['rows'][number]
type SaveState = 'idle' | 'saving' | 'saved' | 'error'
type Local = { grade: Grade | null; comment: string; state: SaveState }

const GRADES: Grade[] = ['A', 'B', 'C']
const ON: Record<Grade, string> = {
  A: 'bg-success text-success-foreground border-2 border-success-foreground',
  B: 'bg-info text-info-foreground border-2 border-info-foreground',
  C: 'bg-danger text-danger-foreground border-2 border-danger-foreground',
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)

/**
 * Bảng xếp loại tháng (App Flow 5 “Bảng xếp loại tháng”, 6 “Chốt kỳ xếp loại”; Design System 6.7).
 * Người xếp loại sửa các dòng của mình (lưu tự động 800 ms); HR xem toàn đơn vị nhóm theo người xếp loại.
 */
export function RatingBoard({ data }: { data: Board }) {
  const router = useRouter()
  const { period } = data
  const open = period.rawStatus === 'OPEN'
  const [local, setLocal] = React.useState<Record<string, Local>>(() => initLocal(data))
  // Đồng bộ lại khi server trả dữ liệu mới (sau áp gợi ý, chốt kỳ…)
  const sig = React.useMemo(() => data.groups.flatMap((g) => g.rows.map((r) => `${r.id}:${r.grade}:${r.comment}`)).join('|'), [data])
  const [seen, setSeen] = React.useState(sig)
  if (seen !== sig) {
    setSeen(sig)
    setLocal(initLocal(data))
  }

  const timers = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  React.useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), [])

  const rowsById = React.useMemo(() => new Map(data.groups.flatMap((g) => g.rows.map((r) => [r.id, r] as const))), [data])

  const save = React.useCallback(async (id: string, v: Local) => {
    setLocal((s) => ({ ...s, [id]: { ...s[id]!, state: 'saving' } }))
    const r = await setRatingAction({ id, grade: v.grade, comment: v.comment })
    setLocal((s) => ({ ...s, [id]: { ...s[id]!, state: r.ok ? 'saved' : 'error' } }))
    if (!r.ok) toast.error(r.error)
  }, [])

  const change = (id: string, patch: Partial<Pick<Local, 'grade' | 'comment'>>) => {
    const row = rowsById.get(id)
    if (!row?.canEdit) return
    setLocal((s) => {
      const next = { ...s[id]!, ...patch, state: 'idle' as SaveState }
      clearTimeout(timers.current[id])
      if (next.grade && isValidRating(next.grade, row.suggested, next.comment)) timers.current[id] = setTimeout(() => void save(id, next), 800)
      return { ...s, [id]: next }
    })
  }

  const mine = data.groups.find((g) => g.isMine && g.rows.some((r) => r.canEdit))
  const scopeRows = mine ? mine.rows : data.groups.flatMap((g) => g.rows)
  const stat = { A: 0, B: 0, C: 0, rated: 0 }
  for (const r of scopeRows) {
    const g = local[r.id]?.grade
    if (g) {
      stat[g]++
      stat.rated++
    }
  }
  const total = scopeRows.length
  const overA = total > 0 && stat.A / total > data.maxShareA

  return (
    <div className="space-y-6">
      {period.rawStatus === 'CLOSED' ? (
        <Alert tone="neutral" title={`Kỳ đã chốt ngày ${period.closedAt ? dateKeyOf(new Date(period.closedAt)).slice(5).split('-').reverse().join('/') : ''}${period.closedBy ? ` bởi ${period.closedBy}` : ''}`}>
          Kết quả chỉ xem. {period.closeNote ? `Ghi chú khi chốt: ${period.closeNote}` : null}
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-border bg-card p-4 text-sm">
        <StatusBadge entity="period" status={period.status} />
        <span>
          Hạn nộp: <strong>{fmtDue(period.dueOn)}</strong>
        </span>
        <span>
          Đã xếp{' '}
          <strong className="tabular-nums">
            {stat.rated}/{total}
          </strong>
          {mine ? ' (người bạn xếp loại)' : ''}
        </span>
        <span className="flex items-center gap-2">
          {GRADES.map((g) => (
            <span key={g} className="inline-flex items-center gap-1">
              <GradeBadge grade={g} />
              <span className="tabular-nums">
                {stat[g]} ({pct(stat[g], total)}%)
              </span>
            </span>
          ))}
        </span>
      </div>

      {overA && open ? (
        <Alert tone="warning" title="Tỷ lệ loại A vượt trần">
          Đang xếp A cho {pct(stat.A, total)}% số người, vượt mức tối đa {Math.round(data.maxShareA * 100)}% theo quy định hiện hành.
        </Alert>
      ) : null}

      {data.isHr ? <HrToolbar data={data} onDone={() => router.refresh()} /> : null}

      {data.groups.length === 0 ? <p className="text-sm text-muted-foreground">Kỳ này không có dòng xếp loại nào.</p> : null}

      {data.groups.map((g) => (
        <GroupSection key={g.rater.id} group={g} data={data} local={local} onChange={change} onRetry={(id) => void save(id, local[id]!)} />
      ))}
    </div>
  )
}

function initLocal(data: Board): Record<string, Local> {
  const m: Record<string, Local> = {}
  for (const g of data.groups) for (const r of g.rows) m[r.id] = { grade: r.grade, comment: r.comment, state: 'idle' }
  return m
}

const fmtDue = (k: string) => `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`

function GroupSection({
  group,
  data,
  local,
  onChange,
  onRetry,
}: {
  group: Group
  data: Board
  local: Record<string, Local>
  onChange: (id: string, patch: Partial<Pick<Local, 'grade' | 'comment'>>) => void
  onRetry: (id: string) => void
}) {
  const router = useRouter()
  const editable = group.rows.some((r) => r.canEdit)
  const open = data.period.rawStatus === 'OPEN'
  const allValid = group.rows.every((r) => isValidRating(local[r.id]?.grade ?? null, r.suggested, local[r.id]?.comment))
  const needCommentCount = group.rows.filter((r) => {
    const g = local[r.id]?.grade ?? null
    return g != null && !isValidRating(g, r.suggested, local[r.id]?.comment)
  }).length
  const saving = group.rows.some((r) => local[r.id]?.state === 'saving')
  const unrated = group.rows.filter((r) => !local[r.id]?.grade).length
  const act = useAction()
  const [confirm, setConfirm] = React.useState(false)
  const [reassign, setReassign] = React.useState(false)
  const tbody = React.useRef<HTMLTableSectionElement>(null)
  const showHeader = data.groups.length > 1 || data.isHr

  const focusRow = (idx: number) => {
    const el = tbody.current?.querySelectorAll<HTMLElement>('[data-grade-group]')[idx]
    el?.focus()
  }

  return (
    <section className="space-y-3" aria-labelledby={`g-${group.rater.id}`}>
      {showHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id={`g-${group.rater.id}`} className="text-base font-semibold">
              {group.units.join(', ')}
            </h2>
            <p className="text-sm text-muted-foreground">
              Người xếp loại: {group.rater.fullName}
              {group.isMine ? ' (bạn)' : ''} · {group.rows.length} người · A {group.stats.A} · B {group.stats.B} · C {group.stats.C}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={group.submittedAt ? 'success' : 'warning'}>{group.submittedAt ? 'Đã nộp' : 'Chưa nộp'}</Badge>
            {data.isHr && open ? (
              <Button size="sm" variant="outline" onClick={() => setReassign(true)}>
                Chuyển người xếp loại
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <h2 id={`g-${group.rater.id}`} className="sr-only">
          Danh sách xếp loại
        </h2>
      )}

      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={!unrated}
            loading={act.pending}
            onClick={() =>
              act.run(() => applySuggestionsAction({ month: data.period.month }), {
                onOk: (r) => {
                  toast.success(`Đã áp gợi ý cho ${r.applied} dòng${r.needComment ? `; ${r.needComment} dòng gợi ý C cần bạn tự chọn và ghi nhận xét` : ''}.`)
                  router.refresh()
                },
              })
            }
          >
            Áp gợi ý cho các dòng chưa xếp
          </Button>
          <Button disabled={!allValid || saving} onClick={() => setConfirm(true)}>
            {group.submittedAt ? 'Nộp lại xếp loại' : 'Nộp xếp loại'}
          </Button>
          {needCommentCount ? <span className="text-sm font-medium text-danger-foreground">{needCommentCount} dòng cần nhận xét</span> : null}
          {!allValid ? <span className="text-sm text-muted-foreground">Nộp được khi mọi dòng đã xếp loại và có nhận xét bắt buộc.</span> : null}
          <span className="text-xs text-muted-foreground">Phím tắt: A / B / C chọn loại, ↑ ↓ chuyển dòng.</span>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Nhân viên</TH>
              <TH className="text-right">Ngày công</TH>
              <TH className="text-right">Lượt trễ tính ngưỡng</TH>
              <TH className="text-right">Vắng không phép</TH>
              <TH className="text-right">Mức cảnh báo</TH>
              <TH>Gợi ý</TH>
              <TH>Xếp loại</TH>
              <TH className="min-w-64">Nhận xét</TH>
            </TR>
          </THead>
          <TBody ref={tbody}>
            {group.rows.map((r, i) => (
              <RatingRow key={r.id} row={r} v={local[r.id]!} index={i} onChange={onChange} onRetry={onRetry} focusRow={focusRow} />
            ))}
          </TBody>
        </Table>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nộp xếp loại tháng {fmtMonth(data.period.month)}?</DialogTitle>
            <DialogDescription>
              {group.rows.length} người · A {countOf(group, local, 'A')} · B {countOf(group, local, 'B')} · C {countOf(group, local, 'C')}. Sau khi nộp bạn vẫn sửa được cho đến khi Nhân sự chốt kỳ.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Để sau
            </Button>
            <Button
              loading={act.pending}
              onClick={() =>
                act.run(() => submitRatingsAction({ month: data.period.month }), {
                  onOk: (r) => {
                    toast.success(`Đã nộp xếp loại ${r.count} người.`)
                    setConfirm(false)
                    router.refresh()
                  },
                })
              }
            >
              Nộp xếp loại
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {reassign ? <ReassignDialog group={group} month={data.period.month} onClose={() => setReassign(false)} /> : null}
    </section>
  )
}

const countOf = (g: Group, local: Record<string, Local>, grade: Grade) => g.rows.filter((r) => local[r.id]?.grade === grade).length

function RatingRow({
  row,
  v,
  index,
  onChange,
  onRetry,
  focusRow,
}: {
  row: Row
  v: Local
  index: number
  onChange: (id: string, patch: Partial<Pick<Local, 'grade' | 'comment'>>) => void
  onRetry: (id: string) => void
  focusRow: (i: number) => void
}) {
  const needComment = !!v.grade && (v.grade === 'C' || v.grade !== row.suggested)
  const missing = needComment && !v.comment.trim()
  const cid = `cmt-${row.id}`
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key.toUpperCase()
    if (k === 'A' || k === 'B' || k === 'C') {
      e.preventDefault()
      onChange(row.id, { grade: k })
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusRow(index + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusRow(index - 1)
    }
  }
  return (
    <TR>
      <TD className="min-w-44">
        <div className="font-medium">{row.employee.fullName}</div>
        <div className="text-xs text-muted-foreground">
          {row.employee.code}
          {row.employee.position ? ` · ${row.employee.position}` : ''}
        </div>
      </TD>
      <TD className="text-right tabular-nums">{row.reasons.workDays}</TD>
      <TD className="text-right tabular-nums">{row.reasons.lateCounted}</TD>
      <TD className="text-right tabular-nums">{row.reasons.absentDays}</TD>
      <TD className="text-right tabular-nums">{row.reasons.warningLevel ? `Mức ${row.reasons.warningLevel}` : '—'}</TD>
      <TD>
        <Tooltip content={row.reasons.text}>
          <Badge tone="neutral" tabIndex={0} aria-label={`Gợi ý ${row.suggested}. ${row.reasons.text}`} className="cursor-help">
            Gợi ý {row.suggested}
          </Badge>
        </Tooltip>
      </TD>
      <TD>
        {row.canEdit ? (
          <div
            role="radiogroup"
            aria-label={`Xếp loại ${row.employee.fullName}`}
            data-grade-group
            tabIndex={0}
            onKeyDown={onKey}
            className="inline-flex gap-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {GRADES.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={v.grade === g}
                tabIndex={-1}
                onClick={() => onChange(row.id, { grade: g })}
                className={cn(
                  'size-10 cursor-pointer rounded-md text-base font-bold transition-colors',
                  v.grade === g ? ON[g] : 'border border-input text-muted-foreground hover:bg-accent',
                )}
              >
                {g}
              </button>
            ))}
          </div>
        ) : (
          <GradeBadge grade={v.grade} />
        )}
      </TD>
      <TD>
        {row.canEdit ? (
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <label htmlFor={cid} className="sr-only">
                Nhận xét cho {row.employee.fullName}
              </label>
              <Input
                id={cid}
                value={v.comment}
                maxLength={1000}
                aria-invalid={missing || undefined}
                aria-describedby={missing ? `${cid}-e` : undefined}
                placeholder={needComment ? (v.grade === 'C' ? 'Bắt buộc với loại C' : 'Bắt buộc khi khác gợi ý') : 'Không bắt buộc'}
                onChange={(e) => onChange(row.id, { comment: e.target.value })}
                className={cn('h-9', missing && 'border-destructive')}
              />
              {missing ? (
                <p id={`${cid}-e`} className="mt-1 text-xs text-destructive">
                  {v.grade === 'C' ? 'Loại C bắt buộc ghi nhận xét.' : 'Xếp khác gợi ý phải ghi lý do.'}
                </p>
              ) : null}
            </div>
            <SaveDot state={v.state} onRetry={() => onRetry(row.id)} />
          </div>
        ) : (
          <span className="text-sm">{v.comment || <span className="text-muted-foreground">—</span>}</span>
        )}
      </TD>
    </TR>
  )
}

function SaveDot({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === 'saving')
    return (
      <span className="flex h-9 items-center gap-1 text-xs whitespace-nowrap text-muted-foreground" aria-live="polite">
        <Loader2 className="size-3 animate-spin" aria-hidden /> Đang lưu
      </span>
    )
  if (state === 'saved')
    return (
      <span className="flex h-9 items-center gap-1 text-xs whitespace-nowrap text-success-foreground" aria-live="polite">
        <Check className="size-3" aria-hidden /> Đã lưu
      </span>
    )
  if (state === 'error')
    return (
      <button type="button" onClick={onRetry} className="h-9 cursor-pointer text-xs whitespace-nowrap text-destructive underline">
        Lưu lại
      </button>
    )
  return <span className="w-14" aria-hidden />
}

// ───────────── HR ─────────────

function HrToolbar({ data, onDone }: { data: Board; onDone: () => void }) {
  const { period } = data
  const month = period.month
  const act = useAction()
  const [dlg, setDlg] = React.useState<null | 'close' | 'force' | 'reopen'>(null)
  const [note, setNote] = React.useState('')
  const pending = data.groups.filter((g) => !g.submittedAt).length
  const open = period.rawStatus === 'OPEN'
  const close = () => {
    setDlg(null)
    setNote('')
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-3">
      <span className="mr-auto text-sm">
        {open ? (
          <>
            Bộ phận đã nộp:{' '}
            <strong className="tabular-nums">
              {data.groups.length - pending}/{data.groups.length}
            </strong>
          </>
        ) : (
          'Kỳ đã chốt — có thể xuất Excel theo mẫu hoặc mở lại kỳ.'
        )}
      </span>
      {open ? (
        <>
          <Button
            variant="outline"
            disabled={!pending}
            loading={act.pending && dlg === null}
            onClick={() => act.run(() => remindRatersAction({ month }), { onOk: (r) => toast.success(r.mails ? `Đã gửi nhắc ${r.mails} người xếp loại chưa nộp.` : 'Không còn ai cần nhắc.') })}
          >
            Nhắc bộ phận chưa nộp
          </Button>
          {pending ? (
            <Button variant="outline" onClick={() => setDlg('force')}>
              Chốt dù còn thiếu
            </Button>
          ) : null}
          <Button disabled={!!pending} onClick={() => setDlg('close')}>
            Chốt kỳ
          </Button>
        </>
      ) : (
        <>
          <Button variant="outline" asChild>
            <a href={`/api/exports/ratings?month=${month}`}>Xuất Excel theo mẫu</a>
          </Button>
          <Button variant="outline" onClick={() => setDlg('reopen')}>
            Mở lại kỳ
          </Button>
        </>
      )}

      <Dialog open={dlg !== null} onOpenChange={(o) => (o ? null : close())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dlg === 'reopen' ? `Mở lại kỳ xếp loại tháng ${fmtMonth(month)}?` : `Chốt kỳ xếp loại tháng ${fmtMonth(month)}?`}</DialogTitle>
            <DialogDescription>
              {dlg === 'reopen'
                ? 'Người xếp loại sửa lại được kết quả; nhân viên vẫn thấy kết quả cũ đến khi chốt lại. Thao tác được ghi nhật ký.'
                : dlg === 'force'
                  ? `Còn ${pending} người xếp loại chưa nộp. Dòng chưa xếp hoặc thiếu nhận xét sẽ nhận kết quả gợi ý. Sau khi chốt, kết quả bị khóa và được gửi mail cho nhân viên.`
                  : 'Sau khi chốt, kết quả bị khóa và được gửi mail cho từng nhân viên.'}
            </DialogDescription>
          </DialogHeader>
          {dlg === 'force' || dlg === 'reopen' ? (
            <Field label={dlg === 'reopen' ? 'Lý do mở lại' : 'Lý do chốt khi còn thiếu'} htmlFor="period-note" required error={act.errors.note ?? act.errors.reason}>
              <Textarea id="period-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
            </Field>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Hủy
            </Button>
            <Button
              variant={dlg === 'reopen' ? 'outline' : 'default'}
              loading={act.pending}
              onClick={() =>
                dlg === 'reopen'
                  ? act.run(() => reopenPeriodAction({ month, reason: note }), {
                      onOk: () => {
                        toast.success(`Đã mở lại kỳ xếp loại tháng ${fmtMonth(month)}.`)
                        close()
                        onDone()
                      },
                    })
                  : act.run(() => closePeriodAction({ month, force: dlg === 'force', note }), {
                      onOk: (r) => {
                        toast.success(`Đã chốt kỳ${r.filled ? `; ${r.filled} dòng nhận kết quả gợi ý` : ''}. Đã xếp hàng ${r.mails} mail kết quả.`)
                        close()
                        onDone()
                      },
                    })
              }
            >
              {dlg === 'reopen' ? 'Mở lại kỳ' : dlg === 'force' ? 'Chốt dù còn thiếu' : 'Chốt kỳ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ReassignDialog({ group, month, onClose }: { group: Group; month: string; onClose: () => void }) {
  const router = useRouter()
  const act = useAction()
  const [who, setWho] = React.useState<PickedEmployee | null>(null)
  const [ids, setIds] = React.useState<Set<string>>(() => new Set(group.rows.map((r) => r.id)))
  const toggle = (id: string) =>
    setIds((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chuyển người xếp loại</DialogTitle>
          <DialogDescription>Đang do {group.rater.fullName} xếp loại. Kết quả đã xếp được giữ nguyên; người mới tiếp tục xếp và nộp.</DialogDescription>
        </DialogHeader>
        <Field label="Người xếp loại mới" htmlFor="new-rater" required error={act.errors.raterEmployeeId}>
          <EmployeePicker id="new-rater" value={who} onChange={setWho} />
        </Field>
        <fieldset className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border p-2">
          <legend className="px-1 text-sm font-medium">
            Nhân viên chuyển ({ids.size}/{group.rows.length})
          </legend>
          {group.rows.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={ids.has(r.id)} onChange={() => toggle(r.id)} />
              {r.employee.fullName} <span className="text-muted-foreground">({r.employee.code})</span>
            </label>
          ))}
        </fieldset>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            disabled={!who || !ids.size}
            loading={act.pending}
            onClick={() =>
              act.run(() => reassignRaterAction({ month, ids: [...ids], raterEmployeeId: who!.id }), {
                onOk: (r) => {
                  toast.success(`Đã chuyển ${r.count} dòng cho ${r.name}.`)
                  onClose()
                  router.refresh()
                },
              })
            }
          >
            Chuyển
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
