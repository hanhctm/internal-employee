'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { NativeSelect, Textarea } from '@/components/ui/input'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { TextField, useForm } from '@/components/employees/form-bits'
import { useAction } from '@/components/use-action'
import { codesFromExcelAction, createAwardDecisionAction, resolveCodesAction } from '@/server/actions/awards'
import { AWARD_CYCLE_LABEL } from '@/lib/constants'
import { cn } from '@/lib/utils'

type AwardTypeOpt = { id: string; name: string; cycle: keyof typeof AWARD_CYCLE_LABEL; requires: { name: string } | null }
type Person = { id: string; code: string; fullName: string; unit?: string; left?: boolean }
type Mode = 'pick' | 'paste' | 'import'

/** Nhập một quyết định khen thưởng cho nhiều người (FR-4.2, 4.3): chọn danh sách, dán mã NV hoặc từ Excel. */
export function AwardDecisionForm({ types, defaultYear, initialMode }: { types: AwardTypeOpt[]; defaultYear: number; initialMode: Mode }) {
  const router = useRouter()
  const { v, set } = useForm({ awardTypeId: types[0]?.id ?? '', periodYear: String(defaultYear), periodHalf: '1', decisionNo: '', decisionDate: '', awardLevel: '', amount: '', note: '' })
  const [file, setFile] = React.useState<UploadedFile | null>(null)
  const [people, setPeople] = React.useState<Person[]>([])
  const [mode, setMode] = React.useState<Mode>(initialMode)
  const [pick, setPick] = React.useState<PickedEmployee | null>(null)
  const [paste, setPaste] = React.useState('')
  const [xlsx, setXlsx] = React.useState<UploadedFile | null>(null)
  const [unknown, setUnknown] = React.useState<string[]>([])
  const act = useAction()
  const resolve = useAction()
  const type = types.find((t) => t.id === v.awardTypeId)

  const addMany = (list: Person[]) =>
    setPeople((ps) => {
      const have = new Set(ps.map((p) => p.id))
      return [...ps, ...list.filter((p) => !have.has(p.id))]
    })
  const onResolved = (r: { employees: Person[]; unknown: string[] }) => {
    addMany(r.employees)
    setUnknown(r.unknown)
    toast.success(`Đã thêm ${r.employees.length} người${r.unknown.length ? `; ${r.unknown.length} mã không tìm thấy` : ''}.`)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(
      () =>
        createAwardDecisionAction({
          awardTypeId: v.awardTypeId,
          periodYear: Number(v.periodYear),
          periodHalf: type?.cycle === 'HALF_YEAR' ? Number(v.periodHalf) : null,
          decisionNo: v.decisionNo,
          decisionDate: v.decisionDate,
          awardLevel: v.awardLevel,
          amount: v.amount ? Number(v.amount) : null,
          note: v.note,
          decisionFileId: file?.id ?? null,
          employeeIds: people.map((p) => p.id),
        }),
      {
        onOk: (r) => {
          toast.success(`Đã ghi nhận ${r.typeName} cho ${r.count} người.`)
          router.push(`/awards?type=${v.awardTypeId}&year=${v.periodYear}`)
          router.refresh()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_420px]">
      <Card className="space-y-4 p-5">
        <CardTitle>Quyết định</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Danh hiệu / hình thức" htmlFor="a-type" required error={act.errors.awardTypeId} className="sm:col-span-2">
            <NativeSelect id="a-type" value={v.awardTypeId} onChange={(e) => set('awardTypeId', e.target.value)}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({AWARD_CYCLE_LABEL[t.cycle]})
                </option>
              ))}
            </NativeSelect>
          </Field>
          <TextField id="a-year" label="Năm" required inputMode="numeric" maxLength={4} value={v.periodYear} onChange={(x) => set('periodYear', x.replace(/\D/g, ''))} error={act.errors.periodYear} />
          {type?.cycle === 'HALF_YEAR' ? (
            <Field label="Đợt" htmlFor="a-half" required error={act.errors.periodHalf}>
              <NativeSelect id="a-half" value={v.periodHalf} onChange={(e) => set('periodHalf', e.target.value)}>
                <option value="1">6 tháng đầu năm</option>
                <option value="2">6 tháng cuối năm</option>
              </NativeSelect>
            </Field>
          ) : (
            <div />
          )}
          <TextField id="a-no" label="Số quyết định" required value={v.decisionNo} onChange={(x) => set('decisionNo', x)} error={act.errors.decisionNo} />
          <TextField id="a-date" label="Ngày quyết định" type="date" required value={v.decisionDate} onChange={(x) => set('decisionDate', x)} error={act.errors.decisionDate} />
          <TextField id="a-level" label="Cấp khen" value={v.awardLevel} onChange={(x) => set('awardLevel', x)} error={act.errors.awardLevel} hint="Vd. Cấp cơ sở, Tổng công ty." />
          <TextField id="a-amount" label="Tiền thưởng mỗi người (đồng)" inputMode="numeric" value={v.amount} onChange={(x) => set('amount', x.replace(/\D/g, ''))} error={act.errors.amount} />
        </div>
        <Field label="File quyết định" htmlFor="a-file" hint="PDF, DOCX, XLSX — tối đa 10 MB.">
          <FileDropzone id="a-file" category="decision" value={file} onChange={setFile} />
        </Field>
        <TextField id="a-note" label="Ghi chú" value={v.note} onChange={(x) => set('note', x)} error={act.errors.note} />
        {type?.requires ? <Alert tone="info">Danh hiệu này yêu cầu đã đạt {type.requires.name} cùng năm — xem trang Gợi ý đủ điều kiện trước khi nhập.</Alert> : null}
      </Card>

      <div className="space-y-4">
        <Card className="space-y-4 p-5">
          <CardTitle>Người được khen ({people.length})</CardTitle>
          <div role="tablist" aria-label="Cách chọn người" className="flex gap-1 border-b border-border">
            {(
              [
                ['pick', 'Chọn từng người'],
                ['paste', 'Dán mã NV'],
                ['import', 'Từ Excel'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={mode === k}
                onClick={() => setMode(k)}
                className={cn('-mb-px h-9 cursor-pointer border-b-2 px-3 text-sm whitespace-nowrap', mode === k ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
              >
                {l}
              </button>
            ))}
          </div>
          {mode === 'pick' ? (
            <Field label="Tìm nhân viên" htmlFor="a-pick">
              <EmployeePicker id="a-pick" value={pick} onChange={(p) => {
                setPick(null)
                if (p) addMany([p])
              }} />
            </Field>
          ) : mode === 'paste' ? (
            <div className="space-y-2">
              <Field label="Danh sách mã NV" htmlFor="a-paste" hint="Mỗi mã một dòng, hoặc cách nhau bởi dấu phẩy.">
                <Textarea id="a-paste" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'NV0001\nNV0002'} />
              </Field>
              <Button type="button" variant="outline" disabled={!paste.trim()} loading={resolve.pending} onClick={() => resolve.run(() => resolveCodesAction({ text: paste }), { onOk: onResolved })}>
                Thêm vào danh sách
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Field label="File Excel danh sách" htmlFor="a-xlsx" hint="Cột tiêu đề “Mã NV” (hoặc mã ở cột A).">
                <FileDropzone id="a-xlsx" category="import" value={xlsx} onChange={setXlsx} />
              </Field>
              <Button type="button" variant="outline" disabled={!xlsx} loading={resolve.pending} onClick={() => resolve.run(() => codesFromExcelAction({ fileId: xlsx!.id }), { onOk: onResolved })}>
                Đọc danh sách từ file
              </Button>
            </div>
          )}
          {unknown.length ? <Alert tone="warning" title={`${unknown.length} mã không tìm thấy`}>{unknown.slice(0, 20).join(', ')}{unknown.length > 20 ? '…' : ''}</Alert> : null}
          {act.errors.employeeIds ? <p className="text-sm text-destructive">{act.errors.employeeIds}</p> : null}
          <ul className="max-h-96 divide-y divide-border overflow-y-auto" aria-label="Danh sách người được khen">
            {people.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {p.fullName} {p.left ? <Badge tone="neutral">Nghỉ việc</Badge> : null}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.code}
                    {p.unit ? ` · ${p.unit}` : ''}
                  </p>
                </div>
                <Button type="button" size="sm" variant="ghost" onClick={() => setPeople((ps) => ps.filter((x) => x.id !== p.id))} aria-label={`Bỏ ${p.fullName}`}>
                  <X className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Hủy
          </Button>
          <Button type="submit" loading={act.pending} disabled={!people.length}>
            Ghi nhận cho {people.length} người
          </Button>
        </div>
      </div>
    </form>
  )
}
