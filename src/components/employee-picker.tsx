'use client'

import * as React from 'react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type PickedEmployee = { id: string; code: string; fullName: string; unit?: string }

/** Ô chọn nhân viên: gõ tên/mã (không dấu cũng được) → danh sách gợi ý từ /api/employees/search. */
export function EmployeePicker({
  id,
  value,
  onChange,
  invalid,
  placeholder = 'Gõ tên hoặc mã nhân viên…',
}: {
  id: string
  value: PickedEmployee | null
  onChange: (v: PickedEmployee | null) => void
  invalid?: boolean
  placeholder?: string
}) {
  const [q, setQ] = React.useState('')
  const [rows, setRows] = React.useState<PickedEmployee[]>([])
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(0)
  const listId = `${id}-list`

  React.useEffect(() => {
    if (q.trim().length < 2) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/employees/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((d: PickedEmployee[]) => {
          setRows(d)
          setActive(0)
        })
        .catch(() => undefined)
    }, 200)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [q])

  if (value)
    return (
      <div className="flex h-10 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm">
        <span className="truncate">
          <span className="font-medium">{value.fullName}</span> <span className="text-muted-foreground tabular-nums">· {value.code}</span>
          {value.unit ? <span className="text-muted-foreground"> · {value.unit}</span> : null}
        </span>
        <button type="button" className="rounded p-1 text-muted-foreground hover:bg-muted" onClick={() => onChange(null)} aria-label="Bỏ chọn nhân viên">
          <X className="size-4" />
        </button>
      </div>
    )

  const shown = q.trim().length >= 2 ? rows : []
  const pick = (r: PickedEmployee) => {
    onChange(r)
    setQ('')
    setOpen(false)
  }
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls={listId}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        className="pl-9"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(shown.length - 1, a + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(0, a - 1))
          } else if (e.key === 'Enter' && shown[active]) {
            e.preventDefault()
            pick(shown[active])
          }
        }}
      />
      {open && shown.length > 0 ? (
        <ul id={listId} role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-popover py-1 text-sm shadow-md">
          {shown.map((r, i) => (
            <li
              key={r.id}
              role="option"
              aria-selected={i === active}
              className={cn('cursor-pointer px-3 py-2', i === active && 'bg-muted')}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(r)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="font-medium">{r.fullName}</span> <span className="text-muted-foreground tabular-nums">· {r.code}</span>
              {r.unit ? <span className="block text-xs text-muted-foreground">{r.unit}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
