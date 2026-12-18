import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { AttentionItem } from '@/server/services/insights'

/** “Cần chú ý” của HR (App Flow 6): mỗi nhóm một dòng có số lượng, mở ra tối đa 5 người. */
export function AttentionList({ items }: { items: AttentionItem[] }) {
  const open = items.filter((i) => i.count > 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cần chú ý</CardTitle>
        <span className="text-xs text-muted-foreground">{open.length ? `${open.reduce((s, i) => s + i.count, 0)} mục` : null}</span>
      </CardHeader>
      {open.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Không có mục nào cần chú ý hôm nay.</p>
      ) : (
        <ul className="divide-y divide-border">
          {open.map((i) => (
            <li key={i.key} className="py-2">
              <details className="group">
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-3 rounded-md px-1 hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
                  <span className="flex-1 text-sm font-medium">{i.label}</span>
                  <Badge tone={i.tone} className="tabular-nums">
                    {i.count}
                  </Badge>
                </summary>
                <ul className="mt-1 space-y-1 pl-8 text-sm">
                  {i.rows.slice(0, 5).map((r) => (
                    <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link href={r.href} className="text-primary hover:underline">
                        {r.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">{r.detail}</span>
                    </li>
                  ))}
                  {i.count > 5 ? (
                    <li>
                      <Link href={i.href} className="text-xs text-primary hover:underline">
                        Xem tất cả {i.count}
                      </Link>
                    </li>
                  ) : null}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
