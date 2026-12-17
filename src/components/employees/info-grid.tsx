import * as React from 'react'

/** Hiển thị cặp nhãn – giá trị (chế độ xem). */
export function InfoGrid({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="mt-0.5 text-sm break-words">{i.value === null || i.value === undefined || i.value === '' ? <span className="text-muted-foreground">—</span> : i.value}</dd>
        </div>
      ))}
    </dl>
  )
}
