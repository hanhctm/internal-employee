'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

function parts(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000))
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mi = m % 60
  if (d) return `${d} ngày ${h} giờ`
  if (h) return `${h} giờ ${mi} phút`
  return `${mi} phút`
}

/** Đếm ngược tới hạn; đỏ khi còn dưới 24 giờ. */
export function Countdown({ to, className }: { to: string; className?: string }) {
  const target = React.useMemo(() => new Date(to).getTime(), [to])
  const [now, setNow] = React.useState<number | null>(null)
  React.useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const t = setInterval(tick, 30_000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [])
  if (now == null) return null
  const left = target - now
  if (left <= 0) return <span className={cn('font-medium text-danger-foreground', className)}>Đã quá hạn</span>
  return <span className={cn('font-medium tabular-nums', left < 86_400_000 ? 'text-danger-foreground' : 'text-foreground', className)}>còn {parts(left)}</span>
}
