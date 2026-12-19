'use client'

import * as React from 'react'
import Link from 'next/link'
import { CheckCircle2, Download, FileWarning } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { useAction } from '@/components/use-action'
import type { ActionResult } from '@/server/actions/_run'
import { cn } from '@/lib/utils'

export type SimpleImportRow = { row: number; code: string; fullName: string; detail: string; action: 'create' | 'skip' | 'error'; errors: string[] }
export type SimpleImportPreview = { rows: SimpleImportRow[]; total: number; creates: number; skips: number; errors: number }
export type SimpleImportResult = { total: number; created: number; skipped: number; failed: number; errorFileId: string | null; note?: string }

function Step({ n, title, active, done }: { n: number; title: string; active: boolean; done: boolean }) {
  return (
    <li className={cn('flex items-center gap-2 text-sm', active ? 'font-medium text-foreground' : 'text-muted-foreground')}>
      <span className={cn('flex size-6 items-center justify-center rounded-full border text-xs', done ? 'border-primary bg-primary text-primary-foreground' : active ? 'border-primary text-primary' : 'border-border')}>{n}</span>
      {title}
    </li>
  )
}

/** Nhập Excel theo file mẫu: tải mẫu → xem trước lỗi theo dòng → nhập dòng hợp lệ + file lỗi (App Flow 6). */
export function SimpleImportWizard(props: {
  id: string
  templateHref: string
  fileLabel: string
  hint: string
  detailHeader: string
  createdLabel: string
  doneHref: string
  doneLabel: string
  preview: (fileId: string) => Promise<ActionResult<SimpleImportPreview>>
  commit: (fileId: string) => Promise<ActionResult<SimpleImportResult>>
}) {
  const [file, setFile] = React.useState<UploadedFile | null>(null)
  const [preview, setPreview] = React.useState<SimpleImportPreview | null>(null)
  const [result, setResult] = React.useState<SimpleImportResult | null>(null)
  const [onlyErrors, setOnlyErrors] = React.useState(true)
  const pv = useAction()
  const im = useAction()
  const step = result ? 3 : preview ? 2 : 1
  const reset = () => {
    setFile(null)
    setPreview(null)
    setResult(null)
  }
  const rows = preview ? preview.rows.filter((r) => !onlyErrors || r.action === 'error') : []

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap gap-6" aria-label="Các bước">
        <Step n={1} title="Tải file" active={step === 1} done={step > 1} />
        <Step n={2} title="Xem trước" active={step === 2} done={step > 2} />
        <Step n={3} title="Kết quả" active={step === 3} done={false} />
      </ol>

      {step < 3 ? (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>1. Tải file mẫu và file dữ liệu</CardTitle>
            <Button variant="outline" size="sm" asChild>
              <a href={props.templateHref}>
                <Download strokeWidth={1.75} /> Tải file mẫu (.xlsx)
              </a>
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{props.hint}</p>
          <div className="max-w-lg">
            <FileDropzone
              id={props.id}
              label={props.fileLabel}
              category="import"
              value={file}
              onChange={(f) => {
                setFile(f)
                setPreview(null)
                if (f) pv.run(() => props.preview(f.id), { onOk: setPreview })
              }}
            />
          </div>
        </Card>
      ) : null}

      {pv.pending ? <p className="text-sm text-muted-foreground">Đang kiểm tra file…</p> : null}

      {preview && step === 2 ? (
        <Card className="space-y-4 p-5">
          <CardTitle>2. Xem trước</CardTitle>
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge tone="neutral">{preview.total} dòng</Badge>
            <Badge tone="success">{preview.creates} sẽ nhập</Badge>
            {preview.skips ? <Badge tone="info">{preview.skips} đã có, bỏ qua</Badge> : null}
            <Badge tone={preview.errors ? 'danger' : 'neutral'}>{preview.errors} dòng lỗi</Badge>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} /> Chỉ hiện dòng lỗi
          </label>
          <div className="max-h-[28rem] overflow-auto rounded-md border border-border" tabIndex={0} role="region" aria-label="Kết quả kiểm tra từng dòng">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Dòng</th>
                  <th className="px-3 py-2 font-medium">Mã NV</th>
                  <th className="px-3 py-2 font-medium">Họ tên</th>
                  <th className="px-3 py-2 font-medium">{props.detailHeader}</th>
                  <th className="px-3 py-2 font-medium">Kết quả</th>
                  <th className="px-3 py-2 font-medium">Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                      {onlyErrors ? 'Không có dòng lỗi.' : 'File không có dòng dữ liệu.'}
                    </td>
                  </tr>
                ) : null}
                {rows.map((r) => (
                  <tr key={r.row} className="border-t border-border align-top">
                    <td className="px-3 py-2 tabular-nums">{r.row}</td>
                    <td className="px-3 py-2 tabular-nums">{r.code || '—'}</td>
                    <td className="px-3 py-2">{r.fullName || '—'}</td>
                    <td className="px-3 py-2">{r.detail || '—'}</td>
                    <td className="px-3 py-2">{r.action === 'error' ? <Badge tone="danger">Lỗi</Badge> : r.action === 'skip' ? <Badge tone="info">Bỏ qua</Badge> : <Badge tone="success">Nhập</Badge>}</td>
                    <td className={cn('px-3 py-2', r.action === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
                      {r.errors.map((e) => (
                        <p key={e}>{r.action === 'error' ? `Dòng ${r.row}: ${e}` : e}</p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!preview.creates} loading={im.pending} onClick={() => file && im.run(() => props.commit(file.id), { onOk: setResult })}>
              Nhập {preview.creates} dòng hợp lệ
            </Button>
            <Button variant="outline" onClick={reset}>
              Chọn file khác
            </Button>
          </div>
        </Card>
      ) : null}

      {result ? (
        <Card className="space-y-4 p-5">
          <CardTitle>3. Kết quả</CardTitle>
          <Alert tone={result.failed ? 'warning' : 'success'} title={result.failed ? `Đã nhập ${result.created}/${result.total} dòng` : 'Nhập thành công'}>
            {result.created} {props.createdLabel}
            {result.skipped ? `, ${result.skipped} dòng đã có nên bỏ qua` : ''}.{result.failed ? ` ${result.failed} dòng lỗi chưa nhập.` : ''}
            {result.note ? ` ${result.note}` : ''}
          </Alert>
          <div className="flex flex-wrap gap-2">
            {result.errorFileId ? (
              <Button variant="outline" asChild>
                <a href={`/api/files/${result.errorFileId}`}>
                  <FileWarning strokeWidth={1.75} /> Tải file lỗi để sửa
                </a>
              </Button>
            ) : (
              <CheckCircle2 className="size-5 text-success-foreground" aria-hidden />
            )}
            <Button variant="outline" onClick={reset}>
              Nhập file khác
            </Button>
            <Button asChild>
              <Link href={props.doneHref}>{props.doneLabel}</Link>
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  )
}
