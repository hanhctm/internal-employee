'use client'

import * as React from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { useAction } from '@/components/use-action'
import { ReviewBody } from '@/components/employees/request-review'
import { reviewLateAction } from '@/server/actions/attendance'
import { LateReviewBody } from './late-review'
import { MakeupReviewBody } from '@/components/makeup/makeup-review'
import { fmtDateTime, fmtRelative } from '@/lib/time'
import { cn } from '@/lib/utils'

export type InboxRow = {
  key: string
  type: 'late' | 'makeup' | 'profile'
  id: string
  employee: { code: string; fullName: string; unit: string }
  related: string
  summary: string
  submittedAt: string
  waitingDays: number
}
const TYPE_LABEL = { late: 'Giải trình', makeup: 'Công bù', profile: 'Thay đổi hồ sơ' } as const

/** Bảng hộp việc + chọn nhiều giải trình → “Chấp nhận (n)” + drawer xử lý (mở theo ?id=type:uuid). */
export function InboxTable({ rows }: { rows: InboxRow[] }) {
  const sp = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const open = sp.get('id')
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const bulk = useAction()

  const go = (key: string | null) => {
    const next = new URLSearchParams(sp.toString())
    if (key) next.set('id', key)
    else next.delete('id')
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false })
  }
  // Xử lý xong → mở mục kế tiếp (App Flow 5)
  const openNext = () => {
    const i = rows.findIndex((r) => r.key === open)
    const nextRow = rows[i + 1] ?? rows.slice(0, Math.max(0, i))[0]
    go(nextRow ? nextRow.key : null)
  }

  const lateRows = rows.filter((r) => r.type === 'late')
  const allChecked = lateRows.length > 0 && lateRows.every((r) => selected.has(r.id))
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const acceptSelected = () =>
    bulk.run(() => reviewLateAction({ ids: [...selected], decision: 'ACCEPT' }), {
      onOk: (r) => {
        toast.success(`Đã chấp nhận ${r.count} giải trình.`)
        setSelected(new Set())
        router.refresh()
      },
    })

  const [type, id] = (open ?? '').split(':') as [string, string | undefined]
  return (
    <>
      {selected.size > 0 ? (
        <div className="sticky top-16 z-10 flex items-center justify-between gap-3 rounded-lg border border-primary bg-accent px-4 py-2" role="region" aria-label="Thao tác hàng loạt">
          <span className="text-sm">Đã chọn {selected.size} giải trình</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setSelected(new Set())}>
              Bỏ chọn
            </Button>
            <Button size="sm" onClick={acceptSelected} loading={bulk.pending}>
              Chấp nhận ({selected.size})
            </Button>
          </div>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH className="w-10">
                <Checkbox
                  aria-label="Chọn tất cả giải trình"
                  checked={allChecked}
                  disabled={!lateRows.length}
                  onChange={() => setSelected(allChecked ? new Set() : new Set(lateRows.map((r) => r.id)))}
                />
              </TH>
              <TH>Nhân viên</TH>
              <TH>Loại</TH>
              <TH>Ngày liên quan</TH>
              <TH>Tóm tắt</TH>
              <TH>Gửi lúc</TH>
              <TH className="text-right">Số ngày chờ</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 ? <EmptyRow colSpan={7}>Không có việc chờ duyệt.</EmptyRow> : null}
            {rows.map((r) => (
              <TR key={r.key} className={cn('cursor-pointer hover:bg-muted/50', open === r.key && 'bg-accent')} onClick={() => go(r.key)}>
                <TD onClick={(e) => e.stopPropagation()}>
                  {r.type === 'late' ? <Checkbox aria-label={`Chọn giải trình của ${r.employee.fullName}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} /> : null}
                </TD>
                <TD>
                  <button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => go(r.key)}>
                    {r.employee.fullName}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {r.employee.code} · {r.employee.unit}
                  </p>
                </TD>
                <TD>
                  <Badge tone={r.type === 'late' ? 'warning' : r.type === 'makeup' ? 'info' : 'neutral'}>{TYPE_LABEL[r.type]}</Badge>
                </TD>
                <TD className="tabular-nums">{r.related}</TD>
                <TD>{r.summary}</TD>
                <TD title={fmtDateTime(new Date(r.submittedAt))} suppressHydrationWarning>
                  {fmtRelative(new Date(r.submittedAt))}
                </TD>
                <TD className={cn('text-right tabular-nums', r.waitingDays > 3 && 'font-semibold text-danger-foreground')}>{r.waitingDays}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Sheet open={!!open && (type === 'late' || type === 'profile' || type === 'makeup')} onOpenChange={(o) => !o && go(null)}>
        <SheetContent side="right" className="sm:w-[640px]">
          {id && type === 'late' ? <LateReviewBody key={open} id={id} onDone={openNext} /> : null}
          {id && type === 'makeup' ? <MakeupReviewBody key={open} id={id} onDone={openNext} /> : null}
          {id && type === 'profile' ? <ReviewBody key={open} id={id} close={() => go(null)} onDone={openNext} /> : null}
        </SheetContent>
      </Sheet>
    </>
  )
}
