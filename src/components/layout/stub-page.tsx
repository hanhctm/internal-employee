import { PageHeader } from '@/components/layout/page-header'
import type { Crumb } from '@/components/ui/breadcrumb'

/** Trang khung tạm (Phase 4) — được thay bằng màn hình thật ở các phase sau. */
export function StubPage({ title, crumbs }: { title: string; crumbs?: Crumb[] }) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} crumbs={crumbs} />
      <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Màn hình này đang được xây dựng.</p>
    </div>
  )
}
