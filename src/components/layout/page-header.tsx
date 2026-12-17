import * as React from 'react'
import { Breadcrumb, type Crumb } from '@/components/ui/breadcrumb'
import { cn } from '@/lib/utils'

/** Design System 5.5: breadcrumb · tiêu đề + nút · mô tả/tab. */
export function PageHeader({
  title,
  crumbs,
  actions,
  description,
  children,
  className,
}: {
  title: React.ReactNode
  crumbs?: Crumb[]
  actions?: React.ReactNode
  description?: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('space-y-2', className)}>
      {crumbs ? <Breadcrumb items={crumbs} /> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  )
}
