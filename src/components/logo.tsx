import { cn } from '@/lib/utils'

/** Logo: cụm chấm (con người kết nối) + tên ứng dụng. Màu lấy theo token. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8 shrink-0', className)}>
      <circle cx="16" cy="11" r="4" className="fill-primary" />
      <path d="M9 24c0-4 3.1-7 7-7s7 3 7 7" className="fill-primary" />
      <circle cx="5" cy="9" r="2.2" className="fill-brand-teal" />
      <circle cx="27" cy="9" r="2.2" className="fill-chart-b" />
      <circle cx="5" cy="21" r="2.2" className="fill-chart-a" />
      <circle cx="27" cy="21" r="2.2" className="fill-warning-foreground" />
      <circle cx="16" cy="3" r="1.8" className="fill-chart-c" />
    </svg>
  )
}

export function Logo({ subtitle, className }: { subtitle?: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-semibold text-foreground">Internal Employee</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle ?? process.env.NEXT_PUBLIC_ORG_NAME ?? 'Quản lý nhân sự nội bộ'}</p>
      </div>
    </div>
  )
}
