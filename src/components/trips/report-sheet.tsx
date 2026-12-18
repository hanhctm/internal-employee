'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { useAction } from '@/components/use-action'
import { submitTripReportAction } from '@/server/actions/trips'

/** Nộp báo cáo sau chuyến (FR-3.6): file + tóm tắt ≤ 1.000 ký tự. */
export function TripReportSheet({ tripId, decisionNo, resubmit, initialSummary }: { tripId: string; decisionNo: string; resubmit: boolean; initialSummary: string | null }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [file, setFile] = React.useState<UploadedFile | null>(null)
  const [summary, setSummary] = React.useState(initialSummary ?? '')
  const act = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) {
      act.setErrors({ fileId: 'Đính kèm file báo cáo.' })
      return
    }
    act.run(() => submitTripReportAction({ tripId, fileId: file.id, summary }), {
      onOk: (r) => {
        toast.success(r.allReported ? `Đã nộp báo cáo. Cả đoàn ${r.decisionNo} đã nộp đủ.` : `Đã nộp báo cáo chuyến ${r.decisionNo}.`)
        setOpen(false)
        router.refresh()
      },
    })
  }
  return (
    <>
      <Button size={resubmit ? 'sm' : 'default'} variant={resubmit ? 'outline' : 'default'} onClick={() => setOpen(true)} className={resubmit ? undefined : 'w-full sm:w-auto'}>
        {resubmit ? 'Nộp lại báo cáo' : 'Nộp báo cáo'}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="sm:w-[480px]">
          <form onSubmit={submit} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>Báo cáo chuyến {decisionNo}</SheetTitle>
              <SheetDescription>Báo cáo kết quả chuyến đi gửi phòng Nhân sự.</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <Field label="File báo cáo" htmlFor="r-file" required error={act.errors.fileId} hint="PDF, DOCX, XLSX — tối đa 10 MB.">
                <FileDropzone id="r-file" category="trip-report" value={file} onChange={setFile} invalid={!!act.errors.fileId} />
              </Field>
              <Field label="Tóm tắt kết quả" htmlFor="r-sum" error={act.errors.summary} hint={`${summary.length}/1.000 ký tự`}>
                <Textarea id="r-sum" rows={6} maxLength={1000} value={summary} onChange={(e) => setSummary(e.target.value)} />
              </Field>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" loading={act.pending}>
                Nộp báo cáo
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  )
}
