'use client'

import * as React from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/status-badge'
import { useAction } from '@/components/use-action'
import { getProfileRequestAction, reviewProfileChangeAction } from '@/server/actions/profile'
import { CHANGE_GROUP_LABEL } from '@/lib/constants'
import { fmtDateTime } from '@/lib/time'
import { cn } from '@/lib/utils'

type Detail = Awaited<ReturnType<typeof getProfileRequestAction>> extends { ok: true; data: infer D } | { ok: false } ? D : never

/** Drawer so sánh Cũ / Mới (App Flow 6). Mở theo ?id= để dùng được link từ thông báo. */
export function RequestReviewDrawer() {
  const sp = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const id = sp.get('id')
  const close = () => {
    const next = new URLSearchParams(sp.toString())
    next.delete('id')
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false })
  }
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && close()}>
      <SheetContent side="right" className="sm:w-[720px]">{id ? <ReviewBody key={id} id={id} close={close} /> : null}</SheetContent>
    </Sheet>
  )
}

export function ReviewBody({ id, close, onDone }: { id: string; close: () => void; onDone?: () => void }) {
  const router = useRouter()
  const [data, setData] = React.useState<Detail | null>(null)
  const [note, setNote] = React.useState('')
  const [rejecting, setRejecting] = React.useState(false)
  const load = useAction()
  const act = useAction()
  const { run: loadRun } = load

  React.useEffect(() => {
    loadRun(() => getProfileRequestAction(id), { onOk: (d) => setData(d as Detail) })
  }, [id, loadRun])

  const pending = data?.status === 'PENDING'

  const decide = (decision: 'APPROVE' | 'REJECT') =>
    act.run(() => reviewProfileChangeAction({ id, decision, note }), {
      success: decision === 'APPROVE' ? 'Đã duyệt và cập nhật hồ sơ.' : 'Đã từ chối đề nghị.',
      onOk: () => {
        if (onDone) onDone()
        else close()
        router.refresh()
      },
    })

  return (
    <>
        <SheetHeader>
          <SheetTitle>{data ? `${CHANGE_GROUP_LABEL[data.group]} — ${data.employee.fullName}` : 'Đề nghị thay đổi hồ sơ'}</SheetTitle>
          <SheetDescription>{data ? `${data.employee.code} · ${data.employee.orgUnit.name} · gửi ${fmtDateTime(data.createdAt)}` : 'Đang tải…'}</SheetDescription>
        </SheetHeader>
        <SheetBody>
          {!data ? (
            <div className="space-y-2">
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <StatusBadge entity="request" status={data.status} />
                {data.reviewedAt ? (
                  <span className="text-xs text-muted-foreground">
                    {data.reviewerName} · {fmtDateTime(data.reviewedAt)}
                  </span>
                ) : null}
              </div>
              {data.reviewNote ? <p className="rounded-md bg-muted p-3 text-sm">Ghi chú: {data.reviewNote}</p> : null}
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Trường</th>
                      {pending ? <th className="px-3 py-2 font-medium">Hiện tại</th> : null}
                      <th className="px-3 py-2 font-medium">{pending ? 'Đề nghị' : 'Giá trị đề nghị'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.label} className={cn('border-t border-border', pending && r.changed && 'bg-warning')}>
                        <td className="px-3 py-2 text-muted-foreground">{r.label}</td>
                        {pending ? <td className="px-3 py-2">{r.old}</td> : null}
                        <td className={cn('px-3 py-2', pending && r.changed && 'font-medium')}>{r.new}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!pending ? <p className="text-xs text-muted-foreground">Giá trị trước và sau khi duyệt được ghi ở tab Lịch sử của hồ sơ.</p> : null}
              <div className="space-y-2">
                <p className="text-sm font-medium">Minh chứng</p>
                {data.evidence.length === 0 && !data.hiddenEvidence ? <p className="text-sm text-muted-foreground">Không có file đính kèm.</p> : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.evidence.map((f) =>
                    f.mimeType.startsWith('image/') ? (
                      <a key={f.id} href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-border" title="Mở ảnh lớn">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/files/${f.id}`} alt={f.name} className="h-48 w-full object-contain bg-muted" />
                      </a>
                    ) : (
                      <a key={f.id} href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border border-border p-3 text-sm text-primary hover:underline">
                        <FileText className="size-4" strokeWidth={1.75} aria-hidden /> {f.name}
                      </a>
                    ),
                  )}
                </div>
                {data.hiddenEvidence ? <p className="text-xs text-muted-foreground">{data.hiddenEvidence} ảnh CCCD chỉ xem được khi có quyền PII_VIEW.</p> : null}
              </div>
              {data.canReview && rejecting ? (
                <Field label="Lý do từ chối" htmlFor="rv-note" required error={act.errors.note}>
                  <Textarea id="rv-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
                </Field>
              ) : null}
            </>
          )}
        </SheetBody>
        {data?.canReview ? (
          <SheetFooter>
            {rejecting ? (
              <>
                <Button variant="outline" onClick={() => setRejecting(false)}>
                  Quay lại
                </Button>
                <Button variant="destructive" loading={act.pending} onClick={() => decide('REJECT')}>
                  Xác nhận từ chối
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setRejecting(true)}>
                  Từ chối
                </Button>
                <Button loading={act.pending} onClick={() => decide('APPROVE')}>
                  Duyệt
                </Button>
              </>
            )}
          </SheetFooter>
        ) : null}
    </>
  )
}
