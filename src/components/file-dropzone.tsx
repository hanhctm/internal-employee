'use client'

import * as React from 'react'
import { Camera, FileText, Loader2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type UploadedFile = { id: string; name: string; size: number }

const ACCEPT: Record<string, string> = {
  avatar: '.jpg,.jpeg,.png',
  cccd: '.jpg,.jpeg,.png,.pdf',
  evidence: '.jpg,.jpeg,.png,.pdf',
  'makeup-plan': '.pdf,.docx,.xlsx',
  decision: '.pdf,.docx,.xlsx',
  'trip-report': '.pdf,.docx,.xlsx',
  import: '.xlsx,.csv',
}
const MAX_MB: Record<string, number> = { avatar: 2, cccd: 5, evidence: 5, 'makeup-plan': 10, decision: 10, 'trip-report': 10, import: 10 }
const LABEL: Record<string, string> = {
  avatar: 'JPG, PNG',
  cccd: 'JPG, PNG, PDF',
  evidence: 'JPG, PNG, PDF',
  'makeup-plan': 'PDF, DOCX, XLSX',
  decision: 'PDF, DOCX, XLSX',
  'trip-report': 'PDF, DOCX, XLSX',
  import: 'XLSX, CSV',
}

export function fmtSize(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** Design System 6.2 — vùng kéo-thả viền nét đứt + nút “Chọn file”; mobile có “Chụp ảnh”. Kiểm tra ở client trước khi gửi, server kiểm tra lại. */
export function FileDropzone({
  id,
  category,
  value,
  onChange,
  ownerEmployeeId,
  capture,
  invalid,
  describedBy,
  maxMb,
  label,
}: {
  id: string
  category: keyof typeof ACCEPT
  value: UploadedFile | null
  onChange: (f: UploadedFile | null) => void
  ownerEmployeeId?: string
  capture?: boolean
  invalid?: boolean
  describedBy?: string
  maxMb?: number
  /** Nhãn cho ô chọn file khi không nằm trong <Field htmlFor> */
  label?: string
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const camRef = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [drag, setDrag] = React.useState(false)
  const limit = maxMb ?? MAX_MB[category] ?? 10

  async function upload(file: File) {
    setError(null)
    const ext = '.' + (file.name.toLowerCase().split('.').pop() ?? '')
    const accept = (ACCEPT[category] ?? '').split(',')
    if (ext === '.xls') return setError('Vui lòng lưu lại file dưới dạng .xlsx hoặc .csv.')
    if (!accept.includes(ext) && !(ext === '.jpeg' && accept.includes('.jpg'))) return setError(`Chỉ chấp nhận ${LABEL[category]}.`)
    if (file.size > limit * 1024 * 1024) return setError(`File vượt quá ${limit} MB.`)
    setBusy(true)
    const fd = new FormData()
    fd.append('file', file)
    fd.append('category', category)
    if (ownerEmployeeId) fd.append('ownerEmployeeId', ownerEmployeeId)
    try {
      const res = await fetch('/api/files', { method: 'POST', body: fd })
      const data = (await res.json().catch(() => ({}))) as { id?: string; name?: string; size?: number; error?: string }
      if (!res.ok || !data.id) setError(data.error ?? 'Không tải lên được file.')
      else onChange({ id: data.id, name: data.name ?? file.name, size: data.size ?? file.size })
    } catch {
      setError('Mất kết nối. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) void upload(f)
  }

  if (value)
    return (
      <div className="flex items-center gap-3 rounded-md border border-input bg-background px-3 py-2">
        <FileText className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{value.name}</p>
          <p className="text-xs text-muted-foreground">{fmtSize(value.size)}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Xóa file" onClick={() => onChange(null)}>
          <X strokeWidth={1.75} />
        </Button>
      </div>
    )

  return (
    <div className="space-y-1.5">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          const f = e.dataTransfer.files?.[0]
          if (f) void upload(f)
        }}
        className={cn(
          'flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-5 text-center',
          drag ? 'border-primary bg-accent' : invalid || error ? 'border-destructive' : 'border-input',
        )}
      >
        {busy ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải lên…
          </p>
        ) : (
          <>
            <Upload className="size-5 text-muted-foreground" strokeWidth={1.75} aria-hidden />
            <p className="text-sm text-muted-foreground">Kéo thả file vào đây hoặc</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} aria-describedby={describedBy}>
                Chọn file
              </Button>
              {capture ? (
                <Button type="button" variant="outline" size="sm" className="md:hidden" onClick={() => camRef.current?.click()}>
                  <Camera strokeWidth={1.75} /> Chụp ảnh
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {LABEL[category]} · tối đa {limit} MB
            </p>
          </>
        )}
        <input ref={inputRef} id={id} type="file" accept={ACCEPT[category]} className="sr-only" onChange={pick} tabIndex={-1} aria-label={label} />
        {capture ? <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} tabIndex={-1} aria-label="Chụp ảnh" /> : null}
      </div>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
