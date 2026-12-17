'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input'
import { useAction } from '@/components/use-action'
import { TextField, useForm } from './form-bits'
import { addMembershipAction, bulkAddMembersAction, candidatesAction, endMembershipAction, updateMembershipAction } from '@/server/actions/unions'
import { todayKey } from '@/lib/time'

type Org = { id: string; code: string; name: string; isParty: boolean; genderRestriction: 'MALE' | 'FEMALE' | null }

const key = (d: Date | string | null | undefined) => (d ? (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10)) : '')

function MembershipFields({ v, set, fe, isParty, withCard }: { v: Record<string, string>; set: (k: string, x: string) => void; fe: Record<string, string>; isParty: boolean; withCard?: boolean }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="m-joined" label="Ngày gia nhập" type="date" required value={v.joinedOn ?? ''} onChange={(x) => set('joinedOn', x)} error={fe.joinedOn} />
        <TextField id="m-cell" label="Chi đoàn / chi bộ / tổ" value={v.cellName ?? ''} onChange={(x) => set('cellName', x)} error={fe.cellName} />
        <TextField id="m-pos" label="Chức vụ trong tổ chức" value={v.positionTitle ?? ''} onChange={(x) => set('positionTitle', x)} error={fe.positionTitle} hint="Vd. Bí thư, Ủy viên, Tổ trưởng." />
      </div>
      {isParty ? (
        <fieldset className="space-y-4 rounded-md border border-border p-4">
          <legend className="px-1 text-sm font-semibold">Thông tin Đảng viên</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="m-admit" label="Ngày vào Đảng" type="date" required value={v.admittedOn ?? ''} onChange={(x) => set('admittedOn', x)} error={fe['party.admittedOn']} />
            <TextField id="m-official" label="Ngày chính thức" type="date" value={v.officialOn ?? ''} onChange={(x) => set('officialOn', x)} error={fe['party.officialOn']} />
            <TextField id="m-card" label="Số thẻ Đảng viên" value={v.cardNo ?? ''} onChange={(x) => set('cardNo', x)} error={fe['party.cardNo']} hint={withCard ? 'Đã có số; để trống nếu không đổi.' : 'Được mã hóa khi lưu.'} />
          </div>
        </fieldset>
      ) : null}
      <Field label="Ghi chú" htmlFor="m-note" error={fe.note}>
        <Textarea id="m-note" rows={2} value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
      </Field>
    </>
  )
}

const partyOf = (v: Record<string, string>) => ({ admittedOn: v.admittedOn ?? '', officialOn: v.officialOn ?? '', cardNo: v.cardNo ?? '' })

export function AddMembershipDialog({ employeeId, gender, orgs, activeOrgIds }: { employeeId: string; gender: 'MALE' | 'FEMALE'; orgs: Org[]; activeOrgIds: string[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const { v, set, setV } = useForm<Record<string, string>>({ organizationId: '', joinedOn: todayKey() })
  const { pending, errors: fe, run } = useAction()
  const available = orgs.filter((o) => !activeOrgIds.includes(o.id))
  const org = orgs.find((o) => o.id === v.organizationId)
  const genderBlocked = !!org?.genderRestriction && org.genderRestriction !== gender
  return (
    <>
      <Button variant="outline" onClick={() => (setV({ organizationId: '', joinedOn: todayKey() }), setOpen(true))} disabled={!available.length}>
        <Plus strokeWidth={1.75} /> Thêm vào tổ chức
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Thêm vào tổ chức đoàn thể</DialogTitle>
            <DialogDescription>Mỗi tổ chức chỉ có 1 tư cách đang sinh hoạt.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Tổ chức" htmlFor="m-org" required error={fe.organizationId ?? (genderBlocked ? `${org?.name} chỉ gồm nhân viên nữ.` : undefined)}>
              <NativeSelect id="m-org" value={v.organizationId} onChange={(e) => set('organizationId', e.target.value)}>
                <option value="">— Chọn tổ chức —</option>
                {available.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <MembershipFields v={v} set={set} fe={fe} isParty={!!org?.isParty} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              loading={pending}
              disabled={!org || genderBlocked}
              onClick={() =>
                run(
                  () =>
                    addMembershipAction({
                      employeeId,
                      organizationId: v.organizationId,
                      joinedOn: v.joinedOn,
                      cellName: v.cellName ?? '',
                      positionTitle: v.positionTitle ?? '',
                      note: v.note ?? '',
                      party: org?.isParty ? partyOf(v) : null,
                    }),
                  {
                    success: `Đã thêm vào ${org?.name}.`,
                    onOk: () => {
                      setOpen(false)
                      router.refresh()
                    },
                  },
                )
              }
            >
              Thêm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export type MembershipRow = {
  id: string
  organization: { name: string; isParty: boolean }
  joinedOn: Date
  cellName: string | null
  positionTitle: string | null
  note: string | null
  party: { admittedOn: Date; officialOn: Date | null; cardMasked: string | null } | null
}

export function EditMembershipDialog({ m }: { m: MembershipRow }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const initial = () => ({
    joinedOn: key(m.joinedOn),
    cellName: m.cellName ?? '',
    positionTitle: m.positionTitle ?? '',
    note: m.note ?? '',
    admittedOn: key(m.party?.admittedOn),
    officialOn: key(m.party?.officialOn),
    cardNo: '',
  })
  const { v, set, setV } = useForm<Record<string, string>>(initial())
  const { pending, errors: fe, run } = useAction()
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => (setV(initial()), setOpen(true))}>
        Sửa
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Sửa — {m.organization.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <MembershipFields v={v} set={set} fe={fe} isParty={m.organization.isParty} withCard={!!m.party?.cardMasked} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              loading={pending}
              onClick={() =>
                run(() => updateMembershipAction({ id: m.id, joinedOn: v.joinedOn, cellName: v.cellName, positionTitle: v.positionTitle, note: v.note, party: m.organization.isParty ? partyOf(v) : null }), {
                  success: 'Đã lưu.',
                  onOk: () => {
                    setOpen(false)
                    router.refresh()
                  },
                })
              }
            >
              Lưu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function EndMembershipDialog({ id, orgName }: { id: string; orgName: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [status, setStatus] = React.useState('')
  const [endedOn, setEndedOn] = React.useState(todayKey())
  const [note, setNote] = React.useState('')
  const { pending, errors: fe, run } = useAction()
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Kết thúc sinh hoạt
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kết thúc sinh hoạt — {orgName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Lý do" htmlFor="end-status" required error={fe.status}>
              <NativeSelect id="end-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">— Chọn —</option>
                <option value="TRANSFERRED">Chuyển sinh hoạt</option>
                <option value="GRADUATED">Đã trưởng thành</option>
                <option value="ENDED">Ra khỏi tổ chức</option>
              </NativeSelect>
            </Field>
            <Field label="Ngày kết thúc" htmlFor="end-on" required error={fe.endedOn}>
              <Input id="end-on" type="date" value={endedOn} onChange={(e) => setEndedOn(e.target.value)} />
            </Field>
            <Field label="Ghi chú" htmlFor="end-note">
              <Textarea id="end-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              loading={pending}
              onClick={() =>
                run(() => endMembershipAction({ id, status, endedOn, note }), {
                  success: 'Đã kết thúc sinh hoạt.',
                  onOk: () => {
                    setOpen(false)
                    router.refresh()
                  },
                })
              }
            >
              Xác nhận
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** /unions/[orgCode]: thêm hàng loạt (lọc sẵn theo giới tính tổ chức). */
export function BulkAddDialog({ org }: { org: { id: string; name: string } }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [list, setList] = React.useState<{ id: string; code: string; fullName: string; orgUnit: { name: string } }[]>([])
  const [picked, setPicked] = React.useState<Set<string>>(new Set())
  const [q, setQ] = React.useState('')
  const [joinedOn, setJoinedOn] = React.useState(todayKey())
  const [cellName, setCellName] = React.useState('')
  const load = useAction()
  const { pending, errors: fe, run } = useAction()
  const shown = list.filter((e) => !q || (e.fullName + ' ' + e.code + ' ' + e.orgUnit.name).toLowerCase().includes(q.toLowerCase()))
  const openDialog = () => {
    setOpen(true)
    setPicked(new Set())
    load.run(() => candidatesAction(org.id), { onOk: setList })
  }
  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })
  return (
    <>
      <Button onClick={openDialog}>
        <Plus strokeWidth={1.75} /> Thêm hàng loạt
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Thêm thành viên — {org.name}</DialogTitle>
            <DialogDescription>Chỉ hiện nhân viên đang làm việc, chưa sinh hoạt trong tổ chức và phù hợp điều kiện giới tính.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="b-joined" label="Ngày gia nhập" type="date" required value={joinedOn} onChange={setJoinedOn} error={fe.joinedOn} />
            <TextField id="b-cell" label="Chi đoàn / chi bộ / tổ" value={cellName} onChange={setCellName} />
          </div>
          <Input placeholder="Lọc theo tên, mã, đơn vị…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Lọc nhân viên" />
          <div className="max-h-72 overflow-y-auto rounded-md border border-border" aria-busy={load.pending}>
            {shown.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{load.pending ? 'Đang tải…' : 'Không có nhân viên phù hợp.'}</p> : null}
            {shown.map((e) => (
              <label key={e.id} className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-0 hover:bg-muted/50">
                <Checkbox checked={picked.has(e.id)} onChange={() => toggle(e.id)} />
                <span className="w-20 tabular-nums text-muted-foreground">{e.code}</span>
                <span className="flex-1 font-medium">{e.fullName}</span>
                <span className="text-muted-foreground">{e.orgUnit.name}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <span className="mr-auto self-center text-sm text-muted-foreground">Đã chọn {picked.size}</span>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              loading={pending}
              disabled={!picked.size}
              onClick={() =>
                run(() => bulkAddMembersAction({ organizationId: org.id, employeeIds: [...picked], joinedOn, cellName }), {
                  onOk: (r) => {
                    toast.success(`Đã thêm ${r.added} thành viên.`)
                    for (const s of r.skipped) toast.warning(`${s.name}: ${s.reason}`)
                    setOpen(false)
                    router.refresh()
                  },
                })
              }
            >
              Thêm {picked.size || ''} người
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
