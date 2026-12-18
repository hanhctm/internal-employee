'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { useAction } from '@/components/use-action'
import { createAttendanceImportAction, previewAttendanceImportAction } from '@/server/actions/attendance'
import { fmtDateKey } from '@/lib/time'

type Mapping = { sheet: number; headerRow: number; codeCol: string; dateCol: string; timeCol: string; dateFormat: 'dd/MM/yyyy' | 'MM/dd/yyyy' | 'yyyy-MM-dd'; combined: boolean }
type Saved = { id: string; name: string; config: Mapping }
type Preview = Awaited<ReturnType<typeof previewAttendanceImportAction>> extends { ok: true; data: infer D } | { ok: false } ? D : never

const NEW = '__new__'
const DEFAULT: Mapping = { sheet: 1, headerRow: 1, codeCol: 'A', dateCol: 'B', timeCol: 'C', dateFormat: 'dd/MM/yyyy', combined: false }

/** Dialog “Nhập file chấm công” (App Flow 6): file → ánh xạ cột → xem trước 20 dòng → xác nhận. */
export function AttendanceImportDialog({ mappings }: { mappings: Saved[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [file, setFile] = React.useState<UploadedFile | null>(null)
  const [mappingId, setMappingId] = React.useState<string>(mappings[0]?.id ?? NEW)
  const [mapping, setMapping] = React.useState<Mapping>(DEFAULT)
  const [saveAs, setSaveAs] = React.useState('')
  const [preview, setPreview] = React.useState<Preview | null>(null)
  const act = useAction()

  const isNew = mappingId === NEW
  const payload = () => ({ fileId: file?.id, ...(isNew ? { mapping } : { mappingId }) })
  const reset = () => {
    setFile(null)
    setPreview(null)
    act.setErrors({})
  }
  const setM = <K extends keyof Mapping>(k: K, v: Mapping[K]) => {
    setMapping((m) => ({ ...m, [k]: v }))
    setPreview(null)
  }
  const doPreview = () => act.run(() => previewAttendanceImportAction(payload()), { onOk: (d) => setPreview(d as Preview) })
  const confirm = () =>
    act.run(() => createAttendanceImportAction({ ...payload(), ...(isNew && saveAs.trim() ? { saveAs: saveAs.trim() } : {}) }), {
      success: 'Đã đưa lô vào hàng đợi xử lý.',
      onOk: (r) => {
        setOpen(false)
        reset()
        router.push(`/attendance/imports/${(r as { id: string }).id}`)
      },
    })

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) reset()
      }}
    >
      <Button onClick={() => setOpen(true)}>
        <Upload aria-hidden /> Nhập file chấm công
      </Button>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Nhập file chấm công</DialogTitle>
          <DialogDescription>File .xlsx hoặc .csv xuất từ máy chấm công: mỗi dòng gồm mã chấm công, ngày, giờ (một ô có thể chứa nhiều giờ).</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          <Field label="File chấm công" htmlFor="ai-file" required error={act.errors.fileId}>
            <FileDropzone
              id="ai-file"
              category="import"
              value={file}
              onChange={(f) => {
                setFile(f)
                setPreview(null)
              }}
            />
          </Field>
          <Field label="Mẫu ánh xạ cột" htmlFor="ai-mapping">
            <NativeSelect
              id="ai-mapping"
              value={mappingId}
              onChange={(e) => {
                setMappingId(e.target.value)
                setPreview(null)
              }}
            >
              {mappings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
              <option value={NEW}>+ Ánh xạ mới…</option>
            </NativeSelect>
          </Field>
          {isNew ? (
            <div className="grid grid-cols-2 gap-3 rounded-md border border-border p-3 sm:grid-cols-4">
              <Field label="Cột mã chấm công" htmlFor="ai-code" required error={act.errors['mapping.codeCol']}>
                <Input id="ai-code" value={mapping.codeCol} maxLength={3} onChange={(e) => setM('codeCol', e.target.value.toUpperCase())} />
              </Field>
              <Field label={mapping.combined ? 'Cột ngày + giờ' : 'Cột ngày'} htmlFor="ai-date" required error={act.errors['mapping.dateCol']}>
                <Input id="ai-date" value={mapping.dateCol} maxLength={3} onChange={(e) => setM('dateCol', e.target.value.toUpperCase())} />
              </Field>
              <Field label="Cột giờ" htmlFor="ai-time" required={!mapping.combined} error={act.errors['mapping.timeCol']}>
                <Input id="ai-time" value={mapping.timeCol} maxLength={3} disabled={mapping.combined} onChange={(e) => setM('timeCol', e.target.value.toUpperCase())} />
              </Field>
              <Field label="Định dạng ngày" htmlFor="ai-fmt">
                <NativeSelect id="ai-fmt" value={mapping.dateFormat} onChange={(e) => setM('dateFormat', e.target.value as Mapping['dateFormat'])}>
                  <option value="dd/MM/yyyy">dd/mm/yyyy</option>
                  <option value="MM/dd/yyyy">mm/dd/yyyy</option>
                  <option value="yyyy-MM-dd">yyyy-mm-dd</option>
                </NativeSelect>
              </Field>
              <Field label="Sheet thứ" htmlFor="ai-sheet">
                <Input id="ai-sheet" type="number" min={1} value={mapping.sheet} onChange={(e) => setM('sheet', Number(e.target.value) || 1)} />
              </Field>
              <Field label="Dòng tiêu đề" htmlFor="ai-header" hint="0 nếu không có">
                <Input id="ai-header" type="number" min={0} value={mapping.headerRow} onChange={(e) => setM('headerRow', Math.max(0, Number(e.target.value) || 0))} />
              </Field>
              <label className="col-span-2 flex items-center gap-2 self-center text-sm">
                <Checkbox checked={mapping.combined} onChange={(e) => setM('combined', e.target.checked)} /> Ngày và giờ chung một cột
              </label>
              <Field label="Lưu mẫu với tên (tùy chọn)" htmlFor="ai-save" className="col-span-2 sm:col-span-4">
                <Input id="ai-save" value={saveAs} onChange={(e) => setSaveAs(e.target.value)} placeholder="vd. Máy chấm công cổng chính" />
              </Field>
            </div>
          ) : null}

          {preview ? (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-medium">{preview.rows.toLocaleString('vi-VN')}</span> dòng ·{' '}
                <span className="font-medium">{preview.punches.toLocaleString('vi-VN')}</span> lần chấm
                {preview.dateFrom ? ` · từ ${fmtDateKey(preview.dateFrom)} đến ${fmtDateKey(preview.dateTo!)}` : ''}
              </p>
              {preview.beforeTracking > 0 ? (
                <Alert tone="warning">
                  {preview.beforeTracking.toLocaleString('vi-VN')} dòng trước ngày {fmtDateKey(preview.lateTrackingStartDate)} sẽ được lưu nhưng không tạo lượt trễ và không gửi mail.
                </Alert>
              ) : null}
              {preview.unmatched.length ? (
                <Alert tone="warning" title={`${preview.unmatched.length} mã chấm công không khớp nhân viên nào`}>
                  {preview.unmatched
                    .slice(0, 15)
                    .map((u) => `${u.code} (${u.rows} dòng)`)
                    .join(', ')}
                  {preview.unmatched.length > 15 ? '…' : ''}. Các dòng này sẽ bị bỏ qua; có thể gán mã cho nhân viên sau khi nhập.
                </Alert>
              ) : null}
              {preview.errorCount ? (
                <Alert tone="danger" title={`${preview.errorCount} dòng lỗi sẽ bị bỏ qua`}>
                  <ul className="list-disc pl-4">
                    {preview.errors.slice(0, 8).map((e) => (
                      <li key={e.row}>
                        Dòng {e.row}
                        {e.code ? ` (${e.code})` : ''}: {e.message}
                      </li>
                    ))}
                  </ul>
                </Alert>
              ) : null}
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <THead>
                    <TR>
                      <TH className="text-right">Dòng</TH>
                      <TH>Mã chấm công</TH>
                      <TH>Nhân viên</TH>
                      <TH>Ngày</TH>
                      <TH>Giờ</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {preview.head.map((h, i) => (
                      <TR key={i}>
                        <TD className="text-right tabular-nums">{h.row}</TD>
                        <TD className="tabular-nums">{h.code}</TD>
                        <TD>{h.employee ?? <span className="text-danger-foreground">Không khớp</span>}</TD>
                        <TD className="tabular-nums">{fmtDateKey(h.date)}</TD>
                        <TD className="tabular-nums">{h.time}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Hủy
          </Button>
          {preview ? (
            <Button onClick={confirm} loading={act.pending} disabled={!preview.punches}>
              Xác nhận nhập
            </Button>
          ) : (
            <Button onClick={doPreview} loading={act.pending} disabled={!file}>
              Xem trước
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
