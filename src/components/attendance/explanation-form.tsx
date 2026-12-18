'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { useAction } from '@/components/use-action'
import { submitExplanationAction } from '@/server/actions/attendance'
import { cn } from '@/lib/utils'

type Reason = { code: string; name: string; requiresActualTime: boolean }
type Initial = { reasonCode: string; content: string; actualInTime: string; evidence: UploadedFile | null }

/** Form giải trình (App Flow 4): nháp lưu trong sessionStorage để không mất khi lỡ đóng tab. */
export function ExplanationForm({
  id,
  reasons,
  initial,
  firstInHHmm,
  editing,
  onCancel,
}: {
  id: string
  reasons: Reason[]
  initial: Initial
  firstInHHmm: string
  editing?: boolean
  onCancel?: () => void
}) {
  const router = useRouter()
  const key = `late-draft:${id}`
  const [v, setV] = React.useState<Initial>(initial)
  const loaded = React.useRef(false)
  const act = useAction()

  // Khôi phục nháp (chỉ khi chưa gửi lần nào)
  React.useEffect(() => {
    if (loaded.current) return
    loaded.current = true
    if (editing) return
    try {
      const raw = sessionStorage.getItem(key)
      if (raw) {
        const d = JSON.parse(raw) as Initial
        queueMicrotask(() => setV((cur) => ({ ...cur, ...d })))
      }
    } catch {
      /* bỏ qua nháp hỏng */
    }
  }, [key, editing])

  const set = <K extends keyof Initial>(k: K, val: Initial[K]) =>
    setV((cur) => {
      const next = { ...cur, [k]: val }
      try {
        sessionStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* storage đầy / bị chặn */
      }
      return next
    })

  const reason = reasons.find((r) => r.code === v.reasonCode)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(
      () =>
        submitExplanationAction({
          id,
          reasonCode: v.reasonCode,
          content: v.content,
          actualInTime: reason?.requiresActualTime ? v.actualInTime : '',
          evidenceFileId: v.evidence?.id ?? null,
        }),
      {
        success: 'Đã gửi giải trình. Quản lý sẽ duyệt và bạn sẽ nhận email kết quả.',
        onOk: () => {
          try {
            sessionStorage.removeItem(key)
          } catch {
            /* ignore */
          }
          onCancel?.()
          router.refresh()
        },
      },
    )
  }
  const errId = (k: string) => (act.errors[k] ? `${k}-error` : undefined)

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <fieldset className="space-y-2" aria-describedby={errId('reasonCode')}>
        <legend className="mb-1 text-sm font-medium">
          Nhóm lý do <span className="text-danger-foreground">*</span>
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {reasons.map((r) => (
            <label
              key={r.code}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              )}
            >
              <input type="radio" name="reasonCode" value={r.code} checked={v.reasonCode === r.code} onChange={() => set('reasonCode', r.code)} className="size-4 accent-[var(--color-primary)]" />
              {r.name}
            </label>
          ))}
        </div>
        {act.errors.reasonCode ? (
          <p id="reasonCode-error" className="text-xs text-danger-foreground">
            {act.errors.reasonCode}
          </p>
        ) : null}
      </fieldset>

      {reason?.requiresActualTime ? (
        <Field label="Giờ vào thực tế" htmlFor="ex-actual" required error={act.errors.actualInTime} hint={`Không muộn hơn giờ chấm công ${firstInHHmm}.`}>
          <Input id="ex-actual" type="time" className="w-40" value={v.actualInTime} max={firstInHHmm} onChange={(e) => set('actualInTime', e.target.value)} aria-invalid={!!act.errors.actualInTime || undefined} />
        </Field>
      ) : null}

      <Field
        label="Nội dung giải trình"
        htmlFor="ex-content"
        required
        error={act.errors.content}
        hint={reason?.code === 'ASSIGNED_OUTSIDE' ? 'Ghi rõ người phân công và địa điểm.' : `Tối thiểu 10 ký tự (${v.content.trim().length}/10).`}
      >
        <Textarea id="ex-content" rows={4} value={v.content} onChange={(e) => set('content', e.target.value)} aria-invalid={!!act.errors.content || undefined} />
      </Field>

      <Field label="Minh chứng (tùy chọn)" htmlFor="ex-evidence" hint="Ảnh hoặc PDF, tối đa 5 MB. Trên điện thoại có thể chụp trực tiếp.">
        <FileDropzone id="ex-evidence" category="evidence" capture value={v.evidence} onChange={(f) => set('evidence', f)} />
      </Field>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        {editing ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Hủy sửa
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link href={`/me/makeup/new?late=${id}`}>Đăng ký làm bù thay vì giải trình</Link>
          </Button>
        )}
        <Button type="submit" loading={act.pending} className="sm:min-w-40">
          {editing ? 'Lưu thay đổi' : 'Gửi giải trình'}
        </Button>
      </div>
    </form>
  )
}
