'use client'

import { useSearchParams } from 'next/navigation'
import { useUrlFilter } from '@/components/filter-form'
import { UNION_SHORT } from '@/lib/constants'
import { cn } from '@/lib/utils'

/** Lọc đoàn thể chọn nhiều, chế độ VÀ/HOẶC (FR-2.5). */
export function UnionFilter({ orgs }: { orgs: { code: string; name: string }[] }) {
  const sp = useSearchParams()
  const set = useUrlFilter()
  const selected = (sp.get('union') ?? '').split(',').filter(Boolean)
  const mode = sp.get('mode') === 'or' ? 'or' : 'and'
  const toggle = (code: string) => {
    const next = selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]
    set({ union: next.join(',') || null })
  }
  return (
    <div className="flex h-9 items-center gap-1 rounded-md border border-input bg-card px-1.5" role="group" aria-label="Lọc theo đoàn thể">
      <span className="px-1 text-xs text-muted-foreground">Đoàn thể</span>
      {orgs.map((o) => (
        <button
          key={o.code}
          type="button"
          title={o.name}
          aria-pressed={selected.includes(o.code)}
          onClick={() => toggle(o.code)}
          className={cn('h-6 rounded-sm px-2 text-xs font-medium', selected.includes(o.code) ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
        >
          {UNION_SHORT[o.code] ?? o.code}
        </button>
      ))}
      {selected.length > 1 ? (
        <button type="button" onClick={() => set({ mode: mode === 'and' ? 'or' : null })} className="ml-1 h-6 rounded-sm border border-border px-2 text-xs" aria-label="Đổi chế độ kết hợp">
          {mode === 'and' ? 'VÀ' : 'HOẶC'}
        </button>
      ) : null}
    </div>
  )
}
