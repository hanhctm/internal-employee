'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect } from '@/components/ui/input'
import { useAction } from '@/components/use-action'
import { deleteCatalogItemAction, upsertAwardTypeAction, upsertCountryAction, upsertLateReasonAction, upsertUnionOrgAction } from '@/server/actions/catalogs'
import type { ActionResult } from '@/server/actions/_run'
import type { CatalogKind } from '@/lib/schemas/catalog'

/** Khung dialog thêm/sửa dùng chung cho các tab danh mục. */
function EditDialog<V>({
  title,
  description,
  initial,
  isNew,
  save,
  children,
}: {
  title: string
  description?: string
  initial: V
  isNew: boolean
  save: (v: V) => Promise<ActionResult<unknown>>
  children: (v: V, set: <K extends keyof V>(k: K, val: V[K]) => void, errors: Record<string, string>) => React.ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [v, setV] = React.useState<V>(initial)
  const act = useAction()
  const set = <K extends keyof V>(k: K, val: V[K]) => setV((c) => ({ ...c, [k]: val }))
  const onOpen = (o: boolean) => {
    if (o) setV(initial)
    setOpen(o)
  }
  return (
    <Dialog open={open} onOpenChange={onOpen}>
      {isNew ? (
        <Button onClick={() => onOpen(true)}>
          <Plus aria-hidden /> Thêm
        </Button>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => onOpen(true)} aria-label={title}>
          <Pencil aria-hidden /> Sửa
        </Button>
      )}
      <DialogContent>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            act.run(() => save(v), {
              success: 'Đã lưu danh mục.',
              onOk: () => {
                setOpen(false)
                router.refresh()
              },
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div className="my-4 space-y-4">{children(v, set, act.errors)}</div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={act.pending}>
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ActiveBox({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <Checkbox id={id} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Đang dùng (bỏ chọn để ẩn khỏi các ô chọn)
    </label>
  )
}

const numOrNull = (s: string) => (s === '' ? null : Number(s))

export function DeleteCatalogButton({ kind, id, label, used }: { kind: CatalogKind; id: string; label: string; used: number }) {
  const router = useRouter()
  const act = useAction()
  const [open, setOpen] = React.useState(false)
  if (used > 0) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" variant="ghost" aria-label={`Xóa ${label}`} onClick={() => setOpen(true)}>
        <Trash2 aria-hidden />
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xóa “{label}”?</DialogTitle>
          <DialogDescription>Mục này chưa được dùng ở đâu nên có thể xóa hẳn. Thao tác được ghi nhật ký.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Hủy
          </Button>
          <Button
            variant="destructive"
            loading={act.pending}
            onClick={() =>
              act.run(() => deleteCatalogItemAction({ kind, id }), {
                success: 'Đã xóa.',
                onOk: () => {
                  setOpen(false)
                  router.refresh()
                },
              })
            }
          >
            Xóa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ───────── Tổ chức đoàn thể ─────────
type UnionV = { id?: string; code: string; name: string; isParty: boolean; genderRestriction: 'MALE' | 'FEMALE' | null; maxAgeYears: number | null; sortOrder: number; isActive: boolean }
export function UnionOrgDialog({ initial }: { initial?: UnionV }) {
  const isNew = !initial
  return (
    <EditDialog<UnionV>
      title={isNew ? 'Thêm tổ chức đoàn thể' : `Sửa ${initial.name}`}
      description="Mã và loại tổ chức (Đảng) không đổi được sau khi tạo. Thông tin tổ chức Đảng chỉ người có quyền party.view xem được."
      isNew={isNew}
      initial={initial ?? { code: '', name: '', isParty: false, genderRestriction: null, maxAgeYears: null, sortOrder: 0, isActive: true }}
      save={upsertUnionOrgAction}
    >
      {(v, set, err) => (
        <>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <Field label="Mã" htmlFor="u-code" required error={err.code}>
              <Input id="u-code" value={v.code} disabled={!isNew} onChange={(e) => set('code', e.target.value.toUpperCase())} />
            </Field>
            <Field label="Tên tổ chức" htmlFor="u-name" required error={err.name}>
              <Input id="u-name" value={v.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Giới hạn giới tính" htmlFor="u-gender" error={err.genderRestriction}>
              <NativeSelect id="u-gender" value={v.genderRestriction ?? ''} onChange={(e) => set('genderRestriction', (e.target.value || null) as UnionV['genderRestriction'])}>
                <option value="">Không giới hạn</option>
                <option value="FEMALE">Chỉ nữ</option>
                <option value="MALE">Chỉ nam</option>
              </NativeSelect>
            </Field>
            <Field label="Tuổi tối đa" htmlFor="u-age" error={err.maxAgeYears} hint="Nhắc khi thành viên đủ tuổi.">
              <Input id="u-age" type="number" min={16} max={70} value={v.maxAgeYears ?? ''} onChange={(e) => set('maxAgeYears', numOrNull(e.target.value))} />
            </Field>
            <Field label="Thứ tự" htmlFor="u-sort" error={err.sortOrder}>
              <Input id="u-sort" type="number" min={0} value={v.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} />
            </Field>
          </div>
          {isNew ? (
            <label htmlFor="u-party" className="flex items-center gap-2 text-sm">
              <Checkbox id="u-party" checked={v.isParty} onChange={(e) => set('isParty', e.target.checked)} />
              Là tổ chức Đảng (dữ liệu nhạy cảm, cần party.view)
            </label>
          ) : null}
          <ActiveBox id="u-active" checked={v.isActive} onChange={(b) => set('isActive', b)} />
        </>
      )}
    </EditDialog>
  )
}

// ───────── Danh hiệu ─────────
type Rule = { window: 'HALF_YEAR_1' | 'YEAR'; requireAllMonthsRated: boolean; maxCountC: number | null; minCountA: number | null }
type AwardV = { id?: string; code: string; name: string; cycle: 'YEAR' | 'HALF_YEAR' | 'ADHOC'; target: 'INDIVIDUAL' | 'FAMILY'; requiresAwardTypeId: string | null; eligibilityRule: Rule | null; sortOrder: number; isActive: boolean }
export function AwardTypeDialog({ initial, options, used = 0 }: { initial?: AwardV; options: { id: string; name: string }[]; used?: number }) {
  const isNew = !initial
  return (
    <EditDialog<AwardV>
      title={isNew ? 'Thêm danh hiệu' : `Sửa ${initial.name}`}
      description="Tiêu chí gợi ý dùng kết quả xếp loại các kỳ đã chốt. Để trống tiêu chí nếu đơn vị chưa cung cấp — trang gợi ý sẽ báo “Chưa cấu hình tiêu chí”."
      isNew={isNew}
      initial={initial ?? { code: '', name: '', cycle: 'YEAR', target: 'INDIVIDUAL', requiresAwardTypeId: null, eligibilityRule: null, sortOrder: 0, isActive: true }}
      save={upsertAwardTypeAction}
    >
      {(v, set, err) => {
        const rule = v.eligibilityRule
        const setRule = (p: Partial<Rule>) => set('eligibilityRule', { ...(rule ?? { window: v.cycle === 'HALF_YEAR' ? 'HALF_YEAR_1' : 'YEAR', requireAllMonthsRated: true, maxCountC: 0, minCountA: null }), ...p })
        return (
          <>
            <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
              <Field label="Mã" htmlFor="a-code" required error={err.code}>
                <Input id="a-code" value={v.code} disabled={!isNew && used > 0} onChange={(e) => set('code', e.target.value.toUpperCase())} />
              </Field>
              <Field label="Tên danh hiệu" htmlFor="a-name" required error={err.name}>
                <Input id="a-name" value={v.name} onChange={(e) => set('name', e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Chu kỳ" htmlFor="a-cycle" required error={err.cycle}>
                <NativeSelect id="a-cycle" value={v.cycle} disabled={!isNew && used > 0} onChange={(e) => set('cycle', e.target.value as AwardV['cycle'])}>
                  <option value="YEAR">Năm</option>
                  <option value="HALF_YEAR">6 tháng</option>
                  <option value="ADHOC">Theo đợt</option>
                </NativeSelect>
              </Field>
              <Field label="Đối tượng" htmlFor="a-target" error={err.target}>
                <NativeSelect id="a-target" value={v.target} onChange={(e) => set('target', e.target.value as AwardV['target'])}>
                  <option value="INDIVIDUAL">Cá nhân</option>
                  <option value="FAMILY">Gia đình</option>
                </NativeSelect>
              </Field>
              <Field label="Thứ tự" htmlFor="a-sort" error={err.sortOrder}>
                <Input id="a-sort" type="number" min={0} value={v.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} />
              </Field>
            </div>
            <Field label="Yêu cầu đã có danh hiệu (cùng năm)" htmlFor="a-req" error={err.requiresAwardTypeId}>
              <NativeSelect id="a-req" value={v.requiresAwardTypeId ?? ''} onChange={(e) => set('requiresAwardTypeId', e.target.value || null)}>
                <option value="">Không yêu cầu</option>
                {options
                  .filter((o) => o.id !== v.id)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </NativeSelect>
            </Field>
            <fieldset className="space-y-3 rounded-md border border-border p-3">
              <legend className="px-1 text-sm font-medium">Tiêu chí gợi ý</legend>
              <label htmlFor="a-has" className="flex items-center gap-2 text-sm">
                <Checkbox id="a-has" checked={!!rule} disabled={v.cycle === 'ADHOC'} onChange={(e) => (e.target.checked ? setRule({}) : set('eligibilityRule', null))} />
                Có gợi ý tự động
              </label>
              {rule ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Cửa sổ" htmlFor="a-win" error={err['eligibilityRule.window']}>
                    <NativeSelect id="a-win" value={rule.window} onChange={(e) => setRule({ window: e.target.value as Rule['window'] })}>
                      <option value="YEAR">Cả năm</option>
                      <option value="HALF_YEAR_1">6 tháng đầu năm</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Số tháng loại A tối thiểu" htmlFor="a-mina" error={err['eligibilityRule.minCountA']}>
                    <Input id="a-mina" type="number" min={0} max={12} value={rule.minCountA ?? ''} onChange={(e) => setRule({ minCountA: numOrNull(e.target.value) })} />
                  </Field>
                  <Field label="Số tháng loại C tối đa" htmlFor="a-maxc" error={err['eligibilityRule.maxCountC']}>
                    <Input id="a-maxc" type="number" min={0} max={12} value={rule.maxCountC ?? ''} onChange={(e) => setRule({ maxCountC: numOrNull(e.target.value) })} />
                  </Field>
                  <label htmlFor="a-all" className="flex items-center gap-2 text-sm sm:col-span-3">
                    <Checkbox id="a-all" checked={rule.requireAllMonthsRated} onChange={(e) => setRule({ requireAllMonthsRated: e.target.checked })} />
                    Phải được xếp loại đủ mọi tháng trong cửa sổ
                  </label>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{v.cycle === 'ADHOC' ? 'Danh hiệu theo đợt không có gợi ý tự động.' : 'Chưa cấu hình tiêu chí.'}</p>
              )}
            </fieldset>
            <ActiveBox id="a-active" checked={v.isActive} onChange={(b) => set('isActive', b)} />
          </>
        )
      }}
    </EditDialog>
  )
}

// ───────── Nhóm lý do trễ ─────────
type ReasonV = { code: string; name: string; requiresActualTime: boolean; sortOrder: number; isActive: boolean; isNew: boolean }
export function LateReasonDialog({ initial }: { initial?: Omit<ReasonV, 'isNew'> }) {
  const isNew = !initial
  return (
    <EditDialog<ReasonV>
      title={isNew ? 'Thêm nhóm lý do trễ' : `Sửa ${initial.name}`}
      isNew={isNew}
      initial={initial ? { ...initial, isNew: false } : { code: '', name: '', requiresActualTime: false, sortOrder: 0, isActive: true, isNew: true }}
      save={upsertLateReasonAction}
    >
      {(v, set, err) => (
        <>
          <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
            <Field label="Mã" htmlFor="l-code" required error={err.code}>
              <Input id="l-code" value={v.code} disabled={!isNew} onChange={(e) => set('code', e.target.value.toUpperCase())} />
            </Field>
            <Field label="Tên" htmlFor="l-name" required error={err.name}>
              <Input id="l-name" value={v.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
          </div>
          <Field label="Thứ tự" htmlFor="l-sort" error={err.sortOrder}>
            <Input id="l-sort" type="number" min={0} className="w-28" value={v.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} />
          </Field>
          <label htmlFor="l-time" className="flex items-center gap-2 text-sm">
            <Checkbox id="l-time" checked={v.requiresActualTime} onChange={(e) => set('requiresActualTime', e.target.checked)} />
            Bắt buộc nhập giờ đến thực tế (vd. quên chấm công)
          </label>
          <ActiveBox id="l-active" checked={v.isActive} onChange={(b) => set('isActive', b)} />
        </>
      )}
    </EditDialog>
  )
}

// ───────── Quốc gia ─────────
type CountryV = { code: string; nameVi: string; isActive: boolean; isNew: boolean }
export function CountryDialog({ initial }: { initial?: Omit<CountryV, 'isNew'> }) {
  const isNew = !initial
  return (
    <EditDialog<CountryV>
      title={isNew ? 'Thêm quốc gia' : `Sửa ${initial.nameVi}`}
      isNew={isNew}
      initial={initial ? { ...initial, isNew: false } : { code: '', nameVi: '', isActive: true, isNew: true }}
      save={upsertCountryAction}
    >
      {(v, set, err) => (
        <>
          <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
            <Field label="Mã ISO" htmlFor="c-code" required error={err.code}>
              <Input id="c-code" maxLength={2} value={v.code} disabled={!isNew} onChange={(e) => set('code', e.target.value.toUpperCase())} />
            </Field>
            <Field label="Tên tiếng Việt" htmlFor="c-name" required error={err.nameVi}>
              <Input id="c-name" value={v.nameVi} onChange={(e) => set('nameVi', e.target.value)} />
            </Field>
          </div>
          <ActiveBox id="c-active" checked={v.isActive} onChange={(b) => set('isActive', b)} />
        </>
      )}
    </EditDialog>
  )
}
