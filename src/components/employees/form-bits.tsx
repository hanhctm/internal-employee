'use client'

import * as React from 'react'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { PROVINCES } from '@/lib/provinces'

export type UnitOption = { id: string; name: string; code: string; depth: number }

/** Ô nhập gắn với state object: <TextField k="phone" …/>. */
export function useForm<T extends Record<string, unknown>>(initial: T) {
  const [v, setV] = React.useState<T>(initial)
  const set = React.useCallback(<K extends keyof T>(k: K, val: T[K]) => setV((s) => ({ ...s, [k]: val })), [])
  return { v, set, setV }
}

export function TextField({
  id,
  label,
  value,
  onChange,
  error,
  required,
  hint,
  type = 'text',
  inputMode,
  autoComplete,
  className,
  maxLength,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  required?: boolean
  hint?: string
  type?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  autoComplete?: string
  className?: string
  maxLength?: number
}) {
  return (
    <Field label={label} htmlFor={id} required={required} error={error} hint={hint} className={className}>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        inputMode={inputMode}
        autoComplete={autoComplete}
        maxLength={maxLength}
      />
    </Field>
  )
}

export function UnitSelect({ id, units, value, onChange, error, required, label = 'Đơn vị', allowEmpty }: { id: string; units: UnitOption[]; value: string; onChange: (v: string) => void; error?: string; required?: boolean; label?: string; allowEmpty?: string }) {
  return (
    <Field label={label} htmlFor={id} required={required} error={error}>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error}>
        <option value="">{allowEmpty ?? '— Chọn đơn vị —'}</option>
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {'\u00a0\u00a0'.repeat(u.depth)}
            {u.name}
          </option>
        ))}
      </NativeSelect>
    </Field>
  )
}

export function ProvinceSelect({ id, value, onChange, error, required, label = 'Tỉnh/thành' }: { id: string; value: string; onChange: (v: string) => void; error?: string; required?: boolean; label?: string }) {
  return (
    <Field label={label} htmlFor={id} required={required} error={error}>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error}>
        <option value="">— Chọn tỉnh/thành —</option>
        {PROVINCES.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </NativeSelect>
    </Field>
  )
}

export function GenderSelect({ id, value, onChange, error, required, allowEmpty }: { id: string; value: string; onChange: (v: string) => void; error?: string; required?: boolean; allowEmpty?: boolean }) {
  return (
    <Field label="Giới tính" htmlFor={id} required={required} error={error}>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error}>
        <option value="">{allowEmpty ? '—' : '— Chọn —'}</option>
        <option value="MALE">Nam</option>
        <option value="FEMALE">Nữ</option>
      </NativeSelect>
    </Field>
  )
}

