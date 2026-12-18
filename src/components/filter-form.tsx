'use client'

import * as React from 'react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
import { Input, NativeSelect } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** Bộ lọc danh sách đồng bộ với URL (chia sẻ được qua link). Đổi giá trị → về trang 1. */
export function useUrlFilter() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  return React.useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(sp.toString())
      for (const [k, v] of Object.entries(patch)) {
        if (v == null || v === '') next.delete(k)
        else next.set(k, v)
      }
      if (!('page' in patch)) next.delete('page')
      const qs = next.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [router, pathname, sp],
  )
}

export function FilterBar({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('flex flex-wrap items-end gap-2', className)}>{children}</div>
}

export function SearchFilter({ name = 'q', placeholder, className }: { name?: string; placeholder: string; className?: string }) {
  const sp = useSearchParams()
  const set = useUrlFilter()
  const [value, setValue] = React.useState(sp.get(name) ?? '')
  React.useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get(name) ?? '') !== value) set({ [name]: value })
    }, 350)
    return () => clearTimeout(t)
  }, [value, name, set, sp])
  return (
    <div className={cn('relative w-full sm:w-72', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-9 pl-9" />
    </div>
  )
}

export function SelectFilter({
  name,
  label,
  options,
  allLabel = 'Tất cả',
  className,
}: {
  name: string
  label: string
  options: { value: string; label: string }[]
  allLabel?: string | null
  className?: string
}) {
  const sp = useSearchParams()
  const set = useUrlFilter()
  return (
    <NativeSelect aria-label={label} value={sp.get(name) ?? ''} onChange={(e) => set({ [name]: e.target.value })} className={cn('h-9 w-auto min-w-40', className)}>
      {allLabel !== null ? <option value="">{`${label}: ${allLabel}`}</option> : null}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </NativeSelect>
  )
}

export function MonthFilter({ name = 'month', value, className }: { name?: string; value: string; className?: string }) {
  const set = useUrlFilter()
  return <Input type="month" aria-label="Tháng" value={value} onChange={(e) => e.target.value && set({ [name]: e.target.value })} className={cn('h-9 w-44', className)} />
}

export function DateFilter({ name, label, value, className }: { name: string; label: string; value: string; className?: string }) {
  const set = useUrlFilter()
  return <Input type="date" aria-label={label} title={label} value={value} onChange={(e) => set({ [name]: e.target.value || undefined, page: undefined })} className={cn('h-9 w-40', className)} />
}
