import { AlertTriangle, Award, Bell, FileSpreadsheet, Globe2, Star, Timer, TimerReset, UserRound } from 'lucide-react'

const ICONS = { late: Timer, makeup: TimerReset, profile: UserRound, rating: Star, warning: AlertTriangle, trip: Globe2, award: Award, import: FileSpreadsheet } as const

export function NotificationIcon({ type, className }: { type: string; className?: string }) {
  const key = type.split('.')[0] as keyof typeof ICONS
  const Icon = ICONS[key] ?? Bell
  return <Icon className={className ?? 'size-4'} strokeWidth={1.75} aria-hidden />
}
