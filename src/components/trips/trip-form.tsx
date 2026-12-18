'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Crown, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Textarea, Checkbox } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { TextField, useForm } from '@/components/employees/form-bits'
import { useAction } from '@/components/use-action'
import { MemberWarnings } from './member-warnings'
import { memberChecksAction, saveTripAction } from '@/server/actions/trips'
import type { tripFormData } from '@/server/services/trips'
import type { MemberWarning } from '@/server/rules/trips'

type FormData = Awaited<ReturnType<typeof tripFormData>>
type Member = { id: string; code: string; fullName: string; unit?: string; isLeader: boolean; reported?: boolean }


/** Tạo / sửa chuyến công tác (App Flow 6): thêm người đi → cảnh báo tức thì (hộ chiếu, trùng lịch, Đảng viên). */
export function TripForm({ data }: { data: FormData }) {
  const router = useRouter()
  const t = data.trip
  const { v, set } = useForm({
    decisionNo: t?.decisionNo ?? '',
    decisionDate: t?.decisionDate ?? '',
    purpose: t?.purpose ?? '',
    hostOrganization: t?.hostOrganization ?? '',
    cities: t?.cities ?? '',
    departOn: t?.departOn ?? '',
    returnOn: t?.returnOn ?? '',
    fundingSource: t?.fundingSource ?? '',
    estimatedCost: t?.estimatedCost != null ? String(t.estimatedCost) : '',
  })
  const [file, setFile] = React.useState<UploadedFile | null>(t?.decisionFile ? { id: t.decisionFile.id, name: t.decisionFile.name, size: t.decisionFile.size } : null)
  const [countries, setCountries] = React.useState<string[]>(t?.countries ?? [])
  const [cq, setCq] = React.useState('')
  const [members, setMembers] = React.useState<Member[]>(t?.members ?? [])
  const [pick, setPick] = React.useState<PickedEmployee | null>(null)
  const [warnings, setWarnings] = React.useState<Record<string, MemberWarning[]>>({})
  const { pending, errors: fe, run } = useAction()

  // Cảnh báo tức thì khi đổi người đi hoặc ngày (debounce 400 ms)
  const memberKey = members.map((m) => m.id).join(',')
  React.useEffect(() => {
    if (!memberKey || !v.departOn || !v.returnOn || v.returnOn < v.departOn) return
    const h = setTimeout(async () => {
      const r = await memberChecksAction({ tripId: t?.id, employeeIds: memberKey.split(','), departOn: v.departOn, returnOn: v.returnOn })
      if (r.ok) setWarnings(r.data)
    }, 400)
    return () => clearTimeout(h)
  }, [memberKey, v.departOn, v.returnOn, t?.id])

  const add = (p: PickedEmployee | null) => {
    setPick(null)
    if (!p || members.some((m) => m.id === p.id)) return
    setMembers((ms) => [...ms, { ...p, isLeader: ms.length === 0 }])
  }
  const remove = (id: string) => setMembers((ms) => {
    const next = ms.filter((m) => m.id !== id)
    if (next.length && !next.some((m) => m.isLeader)) next[0] = { ...next[0]!, isLeader: true }
    return next
  })
  const setLeader = (id: string) => setMembers((ms) => ms.map((m) => ({ ...m, isLeader: m.id === id })))
  const toggleCountry = (code: string) => setCountries((cs) => (cs.includes(code) ? cs.filter((c) => c !== code) : [...cs, code]))
  const countryName = new Map(data.countries.map((c) => [c.code, c.nameVi]))
  const shown = data.countries.filter((c) => !cq || c.nameVi.toLowerCase().includes(cq.toLowerCase()) || c.code.toLowerCase() === cq.toLowerCase())

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(
      () =>
        saveTripAction({
          id: t?.id,
          ...v,
          estimatedCost: v.estimatedCost ? Number(v.estimatedCost.replace(/\D/g, '')) : null,
          decisionFileId: file?.id ?? null,
          countries,
          members: members.map((m) => ({ employeeId: m.id, isLeader: m.isLeader })),
        }),
      {
        onOk: (r) => {
          toast.success(t ? 'Đã lưu chuyến công tác.' : `Đã tạo chuyến công tác${'cancelledLates' in r && r.cancelledLates ? `; ${r.cancelledLates} lượt trễ trong ngày công tác đã hủy` : ''}.`)
          router.push(`/trips/${r.id}`)
          router.refresh()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <Card className="space-y-4 p-5">
          <CardTitle>Quyết định cử đi</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="t-no" label="Số quyết định" required value={v.decisionNo} onChange={(x) => set('decisionNo', x)} error={fe.decisionNo} />
            <TextField id="t-date" label="Ngày quyết định" type="date" required value={v.decisionDate} onChange={(x) => set('decisionDate', x)} error={fe.decisionDate} />
          </div>
          <Field label="File quyết định" htmlFor="t-file" hint="PDF, DOCX, XLSX — tối đa 10 MB.">
            <FileDropzone id="t-file" category="decision" value={file} onChange={setFile} />
          </Field>
        </Card>
        <Card className="space-y-4 p-5">
          <CardTitle>Chuyến đi</CardTitle>
          <Field label="Mục đích" htmlFor="t-purpose" required error={fe.purpose}>
            <Textarea id="t-purpose" rows={3} maxLength={1000} value={v.purpose} onChange={(e) => set('purpose', e.target.value)} aria-invalid={!!fe.purpose} />
          </Field>
          <Field label="Quốc gia" htmlFor="t-cq" required error={fe.countries} hint="Chọn một hoặc nhiều quốc gia.">
            <div className="space-y-2">
              {countries.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {countries.map((c) => (
                    <Badge key={c} tone="info" className="gap-1">
                      {countryName.get(c) ?? c}
                      <button type="button" onClick={() => toggleCountry(c)} aria-label={`Bỏ ${countryName.get(c) ?? c}`} className="cursor-pointer">
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}
              <Input id="t-cq" placeholder="Tìm quốc gia…" value={cq} onChange={(e) => setCq(e.target.value)} className="h-9" />
              <div className="max-h-40 overflow-y-auto rounded-md border border-border p-1" role="group" aria-label="Danh sách quốc gia">
                {shown.map((c) => (
                  <label key={c.code} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-accent">
                    <Checkbox checked={countries.includes(c.code)} onChange={() => toggleCountry(c.code)} />
                    {c.nameVi}
                  </label>
                ))}
                {!shown.length ? <p className="px-2 py-1 text-sm text-muted-foreground">Không có quốc gia phù hợp.</p> : null}
              </div>
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="t-cities" label="Thành phố" value={v.cities} onChange={(x) => set('cities', x)} error={fe.cities} />
            <TextField id="t-host" label="Đơn vị mời / đối tác" value={v.hostOrganization} onChange={(x) => set('hostOrganization', x)} error={fe.hostOrganization} />
            <TextField id="t-depart" label="Ngày đi" type="date" required value={v.departOn} onChange={(x) => set('departOn', x)} error={fe.departOn} />
            <TextField id="t-return" label="Ngày về dự kiến" type="date" required value={v.returnOn} onChange={(x) => set('returnOn', x)} error={fe.returnOn} />
            <TextField id="t-fund" label="Nguồn kinh phí" value={v.fundingSource} onChange={(x) => set('fundingSource', x)} error={fe.fundingSource} />
            <TextField id="t-cost" label="Kinh phí dự kiến (đồng)" inputMode="numeric" value={v.estimatedCost} onChange={(x) => set('estimatedCost', x.replace(/[^\d.]/g, ''))} error={fe.estimatedCost} />
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="space-y-4 p-5">
          <CardTitle>Người đi ({members.length})</CardTitle>
          <Field label="Thêm người đi" htmlFor="t-pick" error={fe.members}>
            <EmployeePicker id="t-pick" value={pick} onChange={add} invalid={!!fe.members} />
          </Field>
          {!members.length ? <p className="text-sm text-muted-foreground">Chưa có ai. Gõ tên hoặc mã nhân viên để thêm.</p> : null}
          <ul className="divide-y divide-border">
            {members.map((m) => {
              const ws = warnings[m.id] ?? []
              return (
                <li key={m.id} className="space-y-1.5 py-2.5" data-member={m.code}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {m.fullName} {m.isLeader ? <Badge tone="info">Trưởng đoàn</Badge> : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {m.code}
                        {m.unit ? ` · ${m.unit}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!m.isLeader ? (
                        <Button type="button" size="sm" variant="ghost" onClick={() => setLeader(m.id)} aria-label={`Đặt ${m.fullName} làm trưởng đoàn`}>
                          <Crown className="size-4" strokeWidth={1.75} />
                        </Button>
                      ) : null}
                      <Button type="button" size="sm" variant="ghost" disabled={m.reported} onClick={() => remove(m.id)} aria-label={`Bỏ ${m.fullName}`} title={m.reported ? 'Đã nộp báo cáo — không bỏ được' : undefined}>
                        <X className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <MemberWarnings items={ws} name={m.fullName} />
                </li>
              )
            })}
          </ul>
        </Card>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Hủy
          </Button>
          <Button type="submit" loading={pending}>
            {t ? 'Lưu thay đổi' : 'Tạo chuyến'}
          </Button>
        </div>
      </div>
    </form>
  )
}
