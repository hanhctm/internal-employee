import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export type Crumb = { label: string; href?: string }

export function Breadcrumb({ items }: { items: Crumb[] }) {
  if (items.length < 2) return null
  const parent = [...items].reverse().find((i) => i.href)
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <ol className="hidden flex-wrap items-center gap-1 md:flex">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 ? <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden /> : null}
            {it.href && i < items.length - 1 ? (
              <Link href={it.href} className="hover:text-foreground">
                {it.label}
              </Link>
            ) : (
              <span className="text-foreground" aria-current="page">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
      {parent?.href ? (
        <Link href={parent.href} className="flex items-center gap-1 md:hidden">
          <ChevronLeft className="size-3.5" strokeWidth={1.75} aria-hidden /> Quay lại {parent.label}
        </Link>
      ) : null}
    </nav>
  )
}
