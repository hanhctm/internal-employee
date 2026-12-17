import * as React from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('rounded-lg border border-border bg-card p-5 text-card-foreground', className)} {...props} />
}
export function CardTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  return <h2 className={cn('text-lg leading-snug font-semibold', className)} {...props} />
}
export function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('mb-4 flex items-center justify-between gap-3', className)} {...props} />
}

export function StatCard({
  label,
  value,
  sub,
  href,
  icon,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  href?: string
  icon?: React.ReactNode
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{label}</span>
        {icon ? <span className="text-brand-teal [&_svg]:size-5">{icon}</span> : null}
      </div>
      <div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div>
      {sub ? <div className="mt-1 text-xs text-muted-foreground">{sub}</div> : null}
    </>
  )
  const cls = 'block rounded-lg border border-border bg-card p-4'
  if (href)
    return (
      <Link href={href} className={cn(cls, 'transition-colors hover:bg-muted/40')}>
        {body}
      </Link>
    )
  return <div className={cls}>{body}</div>
}
