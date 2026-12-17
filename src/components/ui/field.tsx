import * as React from 'react'
import { AlertCircle } from 'lucide-react'
import { Label } from './label'
import { cn } from '@/lib/utils'

export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string
  htmlFor: string
  required?: boolean
  hint?: React.ReactNode
  error?: string | null
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor} required={required}>
        {label}
      </Label>
      {children}
      {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p id={`${htmlFor}-error`} className="flex items-center gap-1 text-xs text-destructive" role="alert">
          <AlertCircle className="size-3.5" strokeWidth={1.75} aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  )
}
