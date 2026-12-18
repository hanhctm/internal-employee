import * as React from 'react'
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'

const tones = {
  info: { cls: 'bg-info text-info-foreground', Icon: Info },
  success: { cls: 'bg-success text-success-foreground', Icon: CheckCircle2 },
  warning: { cls: 'bg-warning text-warning-foreground', Icon: TriangleAlert },
  danger: { cls: 'bg-danger text-danger-foreground', Icon: AlertCircle },
  neutral: { cls: 'bg-neutral text-neutral-foreground', Icon: Info },
} as const

export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: keyof typeof tones
  title?: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  const { cls, Icon } = tones[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-md px-4 py-3 text-sm', cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  )
}
