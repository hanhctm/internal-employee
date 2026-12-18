'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { useAction } from '@/components/use-action'
import { saveRuleSetAction } from '@/server/actions/rules'
import type { RatingRule, RuleSet } from '@/server/rules/rule-set'

type Props = {
  initial: RuleSet
  /** Ngày hiệu lực gợi ý (mặc định ngày mai). */
  defaultFrom: string
  minFrom: string
  shifts: { id: string; name: string }[]
  topApprover: PickedEmployee | null
  /** Đang xem một phiên bản cũ/sắp tới thay vì bản đang áp dụng. */
  sourceLabel: string
}

const GRADES = ['A', 'B', 'C'] as const

function NumInput({ id, value, onChange, min, max, step, suffix, invalid }: { id: string; value: number | undefined; onChange: (v: number | undefined) => void; min?: number; max?: number; step?: number; suffix?: string; invalid?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Input id={id} type="number" inputMode="numeric" className="w-28 tabular-nums" min={min} max={max} step={step ?? 1} value={value ?? ''} aria-invalid={invalid || undefined} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
      {suffix ? <span className="text-sm text-muted-foreground">{suffix}</span> : null}
    </div>
  )
}

export function RulesForm({ initial, defaultFrom, minFrom, shifts, topApprover, sourceLabel }: Props) {
  const router = useRouter()
  const act = useAction()
  const [from, setFrom] = React.useState(defaultFrom)
  const [c, setC] = React.useState<RuleSet>(initial)
  const [approver, setApprover] = React.useState<PickedEmployee | null>(topApprover)
  const [reminders, setReminders] = React.useState(initial.rating.reminderDays.join(', '))
  const e = (k: string) => act.errors[`config.${k}`]
  const level = (i: 0 | 1 | 2, patch: Partial<RuleSet['warningLevels'][number]>) =>
    setC((v) => ({ ...v, warningLevels: v.warningLevels.map((l, j) => (j === i ? { ...l, ...patch } : l)) as RuleSet['warningLevels'] }))
  const rating = (patch: Partial<RuleSet['rating']>) => setC((v) => ({ ...v, rating: { ...v.rating, ...patch } }))
  const rule = (i: number, patch: Partial<RatingRule>) => rating({ rules: c.rating.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  const L = c.warningLevels

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault()
    const reminderDays = reminders
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number)
    const config: RuleSet = { ...c, topApproverEmployeeId: approver?.id ?? null, rating: { ...c.rating, reminderDays } }
    act.run(() => saveRuleSetAction({ effectiveFrom: from, config }), {
      success: `Đã lưu phiên bản quy tắc hiệu lực từ ${from.split('-').reverse().join('/')}.`,
      onOk: () => router.replace('/admin/rules'),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card className="space-y-3">
        <CardHeader className="mb-0">
          <CardTitle>Phiên bản mới</CardTitle>
          <span className="text-xs text-muted-foreground">{sourceLabel}</span>
        </CardHeader>
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Hiệu lực từ ngày" htmlFor="r-from" required error={act.errors.effectiveFrom} hint="Các tháng trước ngày này vẫn tính theo quy tắc cũ.">
            <Input id="r-from" type="date" className="w-44" min={minFrom} value={from} onChange={(ev) => setFrom(ev.target.value)} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <CardHeader className="mb-0">
          <CardTitle>Chấm công và giải trình</CardTitle>
        </CardHeader>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Ca mặc định" htmlFor="r-shift" required error={e('defaultShiftId')}>
            <NativeSelect id="r-shift" value={c.defaultShiftId} onChange={(ev) => setC((v) => ({ ...v, defaultShiftId: ev.target.value }))}>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Ngày bắt đầu tính đi trễ" htmlFor="r-start" required error={e('lateTrackingStartDate')}>
            <Input id="r-start" type="date" value={c.lateTrackingStartDate} onChange={(ev) => setC((v) => ({ ...v, lateTrackingStartDate: ev.target.value }))} />
          </Field>
          <Field label="Người duyệt cấp cao nhất" htmlFor="r-top" error={e('topApproverEmployeeId')} hint="Duyệt giải trình/công bù của người không có cấp trên.">
            <EmployeePicker id="r-top" value={approver} onChange={setApprover} />
          </Field>
          <Field label="Hạn giải trình" htmlFor="r-exp" required error={e('explanationDeadlineWorkingDays')}>
            <NumInput id="r-exp" value={c.explanationDeadlineWorkingDays} min={1} max={10} suffix="ngày làm việc" onChange={(n) => setC((v) => ({ ...v, explanationDeadlineWorkingDays: n as number }))} invalid={!!e('explanationDeadlineWorkingDays')} />
          </Field>
          <Field label="Nhắc giải trình sau" htmlFor="r-rem" required error={e('explanationReminderAfterWorkingDays')}>
            <NumInput id="r-rem" value={c.explanationReminderAfterWorkingDays} min={0} max={10} suffix="ngày làm việc" onChange={(n) => setC((v) => ({ ...v, explanationReminderAfterWorkingDays: n as number }))} invalid={!!e('explanationReminderAfterWorkingDays')} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <CardHeader className="mb-0">
          <CardTitle>Ngưỡng cảnh báo đi trễ (theo tháng)</CardTitle>
        </CardHeader>
        <div className="grid gap-4 lg:grid-cols-3">
          <fieldset className="space-y-3 rounded-md border border-border p-3">
            <legend className="px-1 text-sm font-medium">Mức 1</legend>
            <Field label="Từ số lượt tính ngưỡng" htmlFor="r-l1" required error={e('warningLevels.0.minCounted')}>
              <NumInput id="r-l1" value={L[0]?.minCounted} min={1} suffix="lượt" onChange={(n) => level(0, { minCounted: n })} invalid={!!e('warningLevels.0.minCounted')} />
            </Field>
          </fieldset>
          <fieldset className="space-y-3 rounded-md border border-border p-3">
            <legend className="px-1 text-sm font-medium">Mức 2</legend>
            <Field label="Từ số lượt tính ngưỡng" htmlFor="r-l2" required error={e('warningLevels.1.minCounted')}>
              <NumInput id="r-l2" value={L[1]?.minCounted} min={1} suffix="lượt" onChange={(n) => level(1, { minCounted: n })} invalid={!!e('warningLevels.1.minCounted')} />
            </Field>
            <Field label="hoặc tổng phút trễ từ" htmlFor="r-l2m" error={e('warningLevels.1.orMinTotalMinutes')} hint="Để trống nếu không dùng.">
              <NumInput id="r-l2m" value={L[1]?.orMinTotalMinutes} min={1} suffix="phút" onChange={(n) => level(1, { orMinTotalMinutes: n })} />
            </Field>
          </fieldset>
          <fieldset className="space-y-3 rounded-md border border-border p-3">
            <legend className="px-1 text-sm font-medium">Mức 3</legend>
            <Field label="Mức 2 liên tiếp" htmlFor="r-l3" required error={e('warningLevels.2.consecutiveMonthsAtLevel2')}>
              <NumInput id="r-l3" value={L[2]?.consecutiveMonthsAtLevel2} min={2} suffix="tháng" onChange={(n) => level(2, { consecutiveMonthsAtLevel2: n })} invalid={!!e('warningLevels.2.consecutiveMonthsAtLevel2')} />
            </Field>
          </fieldset>
        </div>
      </Card>

      <Card className="space-y-4">
        <CardHeader className="mb-0">
          <CardTitle>Xếp loại tháng</CardTitle>
        </CardHeader>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Hạn xếp loại" htmlFor="r-due" required error={e('rating.dueDayOfMonth')}>
            <NumInput id="r-due" value={c.rating.dueDayOfMonth} min={1} max={28} suffix="hằng tháng" onChange={(n) => rating({ dueDayOfMonth: n as number })} invalid={!!e('rating.dueDayOfMonth')} />
          </Field>
          <Field label="Ngày nhắc" htmlFor="r-remd" error={e('rating.reminderDays') ?? e('rating.reminderDays.0')} hint="Các ngày trong tháng, cách nhau bởi dấu phẩy.">
            <Input id="r-remd" className="w-full max-w-40" value={reminders} onChange={(ev) => setReminders(ev.target.value)} />
          </Field>
          <Field label="Trần tỷ lệ loại A" htmlFor="r-maxa" required error={e('rating.maxShareA')} hint="Chỉ cảnh báo, không chặn nộp.">
            <NumInput id="r-maxa" value={Math.round(c.rating.maxShareA * 100)} min={0} max={100} suffix="%" onChange={(n) => rating({ maxShareA: n == null ? Number.NaN : n / 100 })} invalid={!!e('rating.maxShareA')} />
          </Field>
          <Field label="Gợi ý khi không vướng quy tắc" htmlFor="r-def" required>
            <NativeSelect id="r-def" className="w-28" value={c.rating.default} onChange={(ev) => rating({ default: ev.target.value as RuleSet['rating']['default'] })}>
              {GRADES.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Quy tắc gợi ý A/B/C</h3>
            <Button type="button" size="sm" variant="outline" onClick={() => rating({ rules: [...c.rating.rules, { code: `RULE_${c.rating.rules.length + 1}`, maxGrade: 'B' }] })}>
              <Plus aria-hidden /> Thêm quy tắc
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Mỗi quy tắc: nếu thỏa một trong các điều kiện thì gợi ý tối đa loại đã chọn. Áp dụng quy tắc chặt nhất.</p>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Mã</th>
                  <th className="px-3 py-2 font-medium">Vắng không phép ≥</th>
                  <th className="px-3 py-2 font-medium">Lượt trễ ≥</th>
                  <th className="px-3 py-2 font-medium">hoặc lượt trễ ≥</th>
                  <th className="px-3 py-2 font-medium">Mức cảnh báo ≥</th>
                  <th className="px-3 py-2 font-medium">Tối đa</th>
                  <th className="px-3 py-2">
                    <span className="sr-only">Xóa</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {c.rating.rules.map((r, i) => {
                  const err = e(`rating.rules.${i}.code`)
                  const num = (key: 'ifAbsentDaysGte' | 'ifLateCountedGte' | 'orLateCountedGte' | 'ifWarningLevelGte', max?: number) => (
                    <Input type="number" aria-label={`${r.code}: ${key}`} className="w-20 tabular-nums" min={key === 'ifWarningLevelGte' ? 1 : 0} max={max} value={r[key] ?? ''} onChange={(ev) => rule(i, { [key]: ev.target.value === '' ? undefined : Number(ev.target.value) })} />
                  )
                  return (
                    <tr key={i} className="align-top">
                      <td className="px-3 py-2">
                        <Input aria-label="Mã quy tắc" className="w-56 font-mono text-xs" value={r.code} aria-invalid={!!err || undefined} onChange={(ev) => rule(i, { code: ev.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })} />
                        {err ? (
                          <p className="mt-1 text-xs text-destructive" role="alert">
                            {err}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">{num('ifAbsentDaysGte')}</td>
                      <td className="px-3 py-2">{num('ifLateCountedGte')}</td>
                      <td className="px-3 py-2">{num('orLateCountedGte')}</td>
                      <td className="px-3 py-2">{num('ifWarningLevelGte', 3)}</td>
                      <td className="px-3 py-2">
                        <NativeSelect aria-label={`${r.code}: loại tối đa`} className="w-20" value={r.maxGrade} onChange={(ev) => rule(i, { maxGrade: ev.target.value as RatingRule['maxGrade'] })}>
                          {GRADES.map((g) => (
                            <option key={g}>{g}</option>
                          ))}
                        </NativeSelect>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button type="button" size="icon" variant="ghost" aria-label={`Xóa quy tắc ${r.code}`} onClick={() => rating({ rules: c.rating.rules.filter((_, j) => j !== i) })}>
                          <Trash2 aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <CardHeader className="mb-0">
          <CardTitle>Công bù, công tác, giấy tờ, email</CardTitle>
        </CardHeader>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Đăng ký công bù trong vòng" htmlFor="r-mk" required error={e('makeup.withinDays')}>
            <NumInput id="r-mk" value={c.makeup.withinDays} min={1} max={90} suffix="ngày" onChange={(n) => setC((v) => ({ ...v, makeup: { ...v.makeup, withinDays: n as number } }))} invalid={!!e('makeup.withinDays')} />
          </Field>
          <Field label="Dung lượng file minh chứng tối đa" htmlFor="r-mkf" required error={e('makeup.maxFileMb')}>
            <NumInput id="r-mkf" value={c.makeup.maxFileMb} min={1} max={10} suffix="MB" onChange={(n) => setC((v) => ({ ...v, makeup: { ...v.makeup, maxFileMb: n as number } }))} invalid={!!e('makeup.maxFileMb')} />
          </Field>
          <Field label="Hạn nộp báo cáo công tác" htmlFor="r-trip" required error={e('trips.reportDueDays')}>
            <NumInput id="r-trip" value={c.trips.reportDueDays} min={1} suffix="ngày sau khi về" onChange={(n) => setC((v) => ({ ...v, trips: { ...v.trips, reportDueDays: n as number } }))} invalid={!!e('trips.reportDueDays')} />
          </Field>
          <Field label="Hộ chiếu còn hiệu lực tối thiểu" htmlFor="r-pp" required error={e('trips.passportMinValidityMonths')}>
            <NumInput id="r-pp" value={c.trips.passportMinValidityMonths} min={0} suffix="tháng tính từ ngày về" onChange={(n) => setC((v) => ({ ...v, trips: { ...v.trips, passportMinValidityMonths: n as number } }))} invalid={!!e('trips.passportMinValidityMonths')} />
          </Field>
          <Field label="Cảnh báo CCCD trước khi hết hạn" htmlFor="r-cccd" required error={e('identity.cccdExpiryWarnDays')}>
            <NumInput id="r-cccd" value={c.identity.cccdExpiryWarnDays} min={0} suffix="ngày" onChange={(n) => setC((v) => ({ ...v, identity: { cccdExpiryWarnDays: n as number } }))} invalid={!!e('identity.cccdExpiryWarnDays')} />
          </Field>
          <Field label="Tốc độ gửi mail tối đa" htmlFor="r-mail" required error={e('email.ratePerMinute')}>
            <NumInput id="r-mail" value={c.email.ratePerMinute} min={1} max={600} suffix="mail/phút" onChange={(n) => setC((v) => ({ ...v, email: { ratePerMinute: n as number } }))} invalid={!!e('email.ratePerMinute')} />
          </Field>
        </div>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
        <Button type="submit" loading={act.pending}>
          Lưu phiên bản mới
        </Button>
      </div>
    </form>
  )
}
