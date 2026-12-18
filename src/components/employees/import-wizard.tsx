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
import { importEmployeesAction, previewImportAction } from '@/server/actions/employees'
import { cn } from '@/lib/utils'

type Preview = Extract<Awaited<ReturnType<typeof previewImportAction>>, { ok: true }>['data']
type Result = Extract<Awaited<ReturnType<typeof importEmployeesAction>>, { ok: true }>['data']

function Step({ n, title, active, done }: { n: number; title: string; active: boolean; done: boolean }) {
  return (
    <li className={cn('flex items-center gap-2 text-sm', active ? 'font-medium text-foreground' : 'text-muted-foreground')}>
      <span className={cn('flex size-6 items-center justify-center rounded-full border text-xs', done ? 'border-primary bg-primary text-primary-foreground' : active ? 'border-primary text-primary' : 'border-border')}>{n}</span>
      {title}
    </li>
  )
}

/** App Flow 6 — Nhập hồ sơ từ Excel: tải mẫu → xem trước lỗi theo dòng → nhập dòng hợp lệ + file lỗi. */
export function ImportWizard() {
  const [file, setFile] = React.useState<UploadedFile | null>(null)
  const [mode, setMode] = React.useState<'create' | 'upsert'>('create')
  const [sendActivation, setSendActivation] = React.useState(true)
  const [preview, setPreview] = React.useState<Preview | null>(null)
  const [result, setResult] = React.useState<Result | null>(null)
  const [onlyErrors, setOnlyErrors] = React.useState(true)
  const pv = useAction()
  const im = useAction()
  const step = result ? 3 : preview ? 2 : 1

  const runPreview = (f: UploadedFile | null, m: 'create' | 'upsert') => {
    setPreview(null)
    if (f) pv.run(() => previewImportAction({ fileId: f.id, mode: m }), { onOk: setPreview })
  }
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
              <a href="/api/templates/employees.xlsx">
                <Download strokeWidth={1.75} /> Tải file mẫu (.xlsx)
              </a>
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">File mẫu có sheet hướng dẫn và danh mục mã đơn vị, tỉnh/thành. Không đổi tên hay thứ tự cột.</p>
          <div className="max-w-lg">
            <FileDropzone
              id="imp-file"
              label="File danh sách nhân viên"
              category="import"
              value={file}
              onChange={(f) => {
                setFile(f)
                runPreview(f, mode)
              }}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Khi Mã NV đã có trong hệ thống</legend>
            {(
              [
                ['create', 'Tạo mới — báo lỗi dòng trùng mã'],
                ['upsert', 'Cập nhật nếu trùng mã NV (ô trống giữ nguyên)'],
              ] as const
            ).map(([val, label]) => (
              <label key={val} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="imp-mode"
                  value={val}
                  checked={mode === val}
                  onChange={() => {
                    setMode(val)
                    runPreview(file, val)
                  }}
                  className="size-4 accent-primary"
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={sendActivation} onChange={(e) => setSendActivation(e.target.checked)} className="mt-0.5" />
            <span>
              Gửi mail kích hoạt ngay
              <span className="block text-xs text-muted-foreground">Hệ thống tạo tài khoản cho nhân viên mới. Bỏ chọn nếu muốn gửi sau từ trang Tài khoản.</span>
            </span>
          </label>
        </Card>
      ) : null}

      {pv.pending ? <p className="text-sm text-muted-foreground">Đang kiểm tra file…</p> : null}

      {preview && step === 2 ? (
        <Card className="space-y-4 p-5">
          <CardTitle>2. Xem trước</CardTitle>
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge tone="neutral">{preview.total} dòng</Badge>
            <Badge tone="success">{preview.creates} tạo mới</Badge>
            {preview.updates ? <Badge tone="info">{preview.updates} cập nhật</Badge> : null}
            <Badge tone={preview.errors ? 'danger' : 'neutral'}>{preview.errors} dòng lỗi</Badge>
          </div>
          {preview.total > 0 ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} /> Chỉ hiện dòng lỗi
            </label>
          ) : null}
          <div className="max-h-[28rem] overflow-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Dòng</th>
                  <th className="px-3 py-2 font-medium">Mã NV</th>
                  <th className="px-3 py-2 font-medium">Họ tên</th>
                  <th className="px-3 py-2 font-medium">Kết quả</th>
                  <th className="px-3 py-2 font-medium">Lỗi</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                      {onlyErrors ? 'Không có dòng lỗi.' : 'File không có dòng dữ liệu.'}
                    </td>
                  </tr>
                ) : null}
                {rows.map((r) => (
                  <tr key={r.row} className="border-t border-border align-top">
                    <td className="px-3 py-2 tabular-nums">{r.row}</td>
                    <td className="px-3 py-2 tabular-nums">{r.code || '—'}</td>
                    <td className="px-3 py-2">{r.fullName || '—'}</td>
                    <td className="px-3 py-2">{r.action === 'error' ? <Badge tone="danger">Lỗi</Badge> : r.action === 'update' ? <Badge tone="info">Cập nhật</Badge> : <Badge tone="success">Tạo mới</Badge>}</td>
                    <td className="px-3 py-2 text-destructive">
                      {r.errors.map((e) => (
                        <p key={e}>
                          Dòng {r.row}: {e}
                        </p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!preview.valid}
              loading={im.pending}
              onClick={() => file && im.run(() => importEmployeesAction({ fileId: file.id, mode, sendActivation }), { onOk: setResult })}
            >
              Nhập {preview.valid} dòng hợp lệ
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
          <Alert tone={result.failed ? 'warning' : 'success'} title={result.failed ? `Đã nhập ${result.created + result.updated}/${result.total} dòng` : 'Nhập thành công'}>
            {result.created} nhân viên mới, {result.updated} cập nhật, {result.accounts} tài khoản được tạo{sendActivation && result.accounts ? ' và đã xếp hàng mail kích hoạt' : ''}.
            {result.failed ? ` ${result.failed} dòng lỗi chưa nhập.` : ''}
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
              <Link href="/employees">Về danh sách nhân viên</Link>
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  )
}
