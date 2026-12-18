import * as React from 'react'
import { cn } from '@/lib/utils'

export function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return (
    // tabIndex: vùng cuộn ngang dùng được bằng bàn phím trên màn hẹp (axe scrollable-region-focusable)
    <div tabIndex={0} className="relative w-full overflow-x-auto rounded-lg border border-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <table className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  )
}
export function THead({ className, ...props }: React.ComponentProps<'thead'>) {
  return <thead className={cn('sticky top-0 z-10 bg-surface', className)} {...props} />
}
export function TBody(props: React.ComponentProps<'tbody'>) {
  return <tbody {...props} />
}
export function TR({ className, ...props }: React.ComponentProps<'tr'>) {
  return <tr className={cn('h-11 border-b border-border last:border-b-0 hover:bg-muted/50 data-[selected=true]:bg-accent', className)} {...props} />
}
export function TH({ className, ...props }: React.ComponentProps<'th'>) {
  return <th className={cn('h-10 px-3 text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground', className)} {...props} />
}
export function TD({ className, ...props }: React.ComponentProps<'td'>) {
  return <td className={cn('px-3 py-2.5 align-middle', className)} {...props} />
}
export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-6 text-center text-sm text-muted-foreground">
        {children}
      </td>
    </tr>
  )
}
