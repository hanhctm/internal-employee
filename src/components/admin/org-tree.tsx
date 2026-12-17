'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { GripVertical, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect } from '@/components/ui/input'
import { useAction } from '@/components/use-action'
import { TextField } from '@/components/employees/form-bits'
import { moveOrgUnitAction, upsertOrgUnitAction } from '@/server/actions/org-units'
import { cn } from '@/lib/utils'

type Unit = {
  id: string
  code: string
  name: string
  parentId: string | null
  sortOrder: number
  isActive: boolean
  depth: number
  manager: { id: string; code: string; fullName: string } | null
  shift: string | null
  headcount: number
}
type Manager = { id: string; code: string; fullName: string; position: string; orgUnit: { name: string } }

/** Cây kéo-thả để đổi cấp cha; mỗi nút: mã, tên, quản lý, ca mặc định (App Flow 8). */
export function OrgTree({ units, managers, canEdit }: { units: Unit[]; managers: Manager[]; canEdit: boolean }) {
  const router = useRouter()
  const [dragId, setDragId] = React.useState<string | null>(null)
  const [overId, setOverId] = React.useState<string | null>(null)
  const [edit, setEdit] = React.useState<Partial<Unit> | null>(null)
  const move = useAction()
  const descendants = React.useMemo(() => {
    const map = new Map<string, Set<string>>()
    const kids = (id: string): Set<string> => {
      if (map.has(id)) return map.get(id)!
      const s = new Set<string>()
      for (const u of units.filter((x) => x.parentId === id)) {
        s.add(u.id)
        for (const d of kids(u.id)) s.add(d)
      }
      map.set(id, s)
      return s
    }
    units.forEach((u) => kids(u.id))
    return map
  }, [units])
  const canDrop = (target: string) => !!dragId && dragId !== target && !descendants.get(dragId)?.has(target) && units.find((u) => u.id === dragId)?.parentId !== target

  const drop = (target: string) => {
    if (!dragId || !canDrop(target)) return
    const id = dragId
    setDragId(null)
    setOverId(null)
    move.run(() => moveOrgUnitAction({ id, parentId: target }), { success: 'Đã chuyển đơn vị.', onOk: () => router.refresh() })
  }

  return (
    <div className="space-y-3">
      {canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Kéo biểu tượng ⋮⋮ thả vào đơn vị khác để đổi đơn vị cha.</p>
          <Button onClick={() => setEdit({ parentId: units[0]?.id ?? null, isActive: true, sortOrder: 0 })}>
            <Plus strokeWidth={1.75} /> Thêm đơn vị
          </Button>
        </div>
      ) : null}
      <ul className="divide-y divide-border rounded-lg border border-border bg-card" role="tree" aria-label="Cây đơn vị" aria-busy={move.pending}>
        {units.map((u) => (
          <li
            key={u.id}
            role="treeitem"
            aria-level={u.depth + 1}
            aria-selected={false}
            onDragOver={(e) => {
              if (canDrop(u.id)) {
                e.preventDefault()
                setOverId(u.id)
              }
            }}
            onDragLeave={() => setOverId((o) => (o === u.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault()
              drop(u.id)
            }}
            className={cn('flex items-center gap-3 px-3 py-2.5', overId === u.id && 'bg-accent ring-2 ring-primary ring-inset', !u.isActive && 'opacity-60')}
            style={{ paddingLeft: `${0.75 + u.depth * 1.5}rem` }}
          >
            {canEdit && u.parentId ? (
              <span draggable onDragStart={() => setDragId(u.id)} onDragEnd={() => (setDragId(null), setOverId(null))} className="cursor-grab text-muted-foreground" aria-label={`Kéo để chuyển ${u.name}`} title="Kéo để chuyển">
                <GripVertical className="size-4" strokeWidth={1.75} />
              </span>
            ) : (
              <span className="w-4" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {u.name} <span className="text-xs font-normal text-muted-foreground tabular-nums">· {u.code}</span>
                {!u.isActive ? (
                  <Badge tone="neutral" className="ml-2">
                    Ngưng hoạt động
                  </Badge>
                ) : null}
              </p>
              <p className="text-xs text-muted-foreground">
                Quản lý: {u.manager ? u.manager.fullName : <span className="text-warning-foreground">chưa có</span>} · Ca mặc định: {u.shift ?? 'theo đơn vị cha'} · {u.headcount} nhân viên
              </p>
            </div>
            {canEdit ? (
              <Button variant="ghost" size="sm" onClick={() => setEdit(u)} aria-label={`Sửa ${u.name}`}>
                <Pencil strokeWidth={1.75} />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {edit ? <UnitSheet key={edit.id ?? 'new'} unit={edit} units={units} managers={managers} onClose={() => setEdit(null)} /> : null}
    </div>
  )
}

function UnitSheet({ unit, units, managers, onClose }: { unit: Partial<Unit>; units: Unit[]; managers: Manager[]; onClose: () => void }) {
  const router = useRouter()
  const [v, setV] = React.useState({
    code: unit.code ?? '',
    name: unit.name ?? '',
    parentId: unit.parentId ?? '',
    managerEmployeeId: unit.manager?.id ?? '',
    sortOrder: String(unit.sortOrder ?? 0),
    isActive: unit.isActive ?? true,
  })
  const [mq, setMq] = React.useState('')
  const { pending, errors: fe, run } = useAction()
  const isRoot = !!unit.id && !unit.parentId
  const shownManagers = managers.filter((m) => !mq || (m.fullName + ' ' + m.code + ' ' + m.orgUnit.name).toLowerCase().includes(mq.toLowerCase()) || m.id === v.managerEmployeeId)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(
      () =>
        upsertOrgUnitAction({
          id: unit.id,
          code: v.code,
          name: v.name,
          parentId: v.parentId || null,
          managerEmployeeId: v.managerEmployeeId || null,
          sortOrder: v.sortOrder,
          isActive: v.isActive,
        }),
      {
        success: unit.id ? 'Đã lưu đơn vị.' : 'Đã thêm đơn vị.',
        onOk: () => {
          onClose()
          router.refresh()
        },
      },
    )
  }
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right">
        <form onSubmit={submit} className="flex h-full flex-col" noValidate>
          <SheetHeader>
            <SheetTitle>{unit.id ? `Sửa đơn vị ${unit.name}` : 'Thêm đơn vị'}</SheetTitle>
            <SheetDescription>Quản lý đơn vị là người duyệt giải trình, công bù và xếp loại của nhân viên trong đơn vị.</SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <TextField id="ou-code" label="Mã" required value={v.code} onChange={(x) => setV({ ...v, code: x })} error={fe.code} />
              <TextField id="ou-name" label="Tên đơn vị" required value={v.name} onChange={(x) => setV({ ...v, name: x })} error={fe.name} className="col-span-2" />
            </div>
            {!isRoot ? (
              <Field label="Đơn vị cha" htmlFor="ou-parent" required error={fe.parentId}>
                <NativeSelect id="ou-parent" value={v.parentId} onChange={(e) => setV({ ...v, parentId: e.target.value })}>
                  <option value="">— Chọn —</option>
                  {units
                    .filter((u) => u.id !== unit.id && u.isActive)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {'\u00a0\u00a0'.repeat(u.depth)}
                        {u.name}
                      </option>
                    ))}
                </NativeSelect>
              </Field>
            ) : null}
            <Field label="Quản lý trực tiếp" htmlFor="ou-mgr" error={fe.managerEmployeeId}>
              <Input placeholder="Lọc theo tên, mã…" value={mq} onChange={(e) => setMq(e.target.value)} aria-label="Lọc người quản lý" className="mb-2" />
              <NativeSelect id="ou-mgr" value={v.managerEmployeeId} onChange={(e) => setV({ ...v, managerEmployeeId: e.target.value })}>
                <option value="">— Chưa có —</option>
                {shownManagers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} · {m.code} · {m.orgUnit.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <TextField id="ou-sort" label="Thứ tự hiển thị" type="number" value={v.sortOrder} onChange={(x) => setV({ ...v, sortOrder: x })} error={fe.sortOrder} />
            {unit.id && !isRoot ? (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} className="mt-0.5" />
                <span>
                  Đang hoạt động
                  <span className="block text-xs text-muted-foreground">Chỉ ngưng được khi đơn vị không còn nhân viên và đơn vị con.</span>
                </span>
              </label>
            ) : null}
          </SheetBody>
          <SheetFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={pending}>
              Lưu
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
