import * as React from 'react'
import { cn } from '@/lib/utils'

export function Label({ className, required, children, ...props }: React.ComponentProps<'label'> & { required?: boolean }) {
  return (
    <label className={cn('text-sm leading-none font-medium text-foreground', className)} {...props}>
      {children}
      {required ? <span className="ml-0.5 text-destructive" aria-hidden>*</span> : null}
    </label>
  )
}
