import { cn } from '@/lib/utils'

export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  const a = parts.length > 1 ? parts[parts.length - 2]![0] : ''
  const b = parts[parts.length - 1]?.[0] ?? ''
  return (a + b).toUpperCase()
}

export function Avatar({ name, src, size = 32, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-xs font-semibold text-accent-foreground', className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {/* Chữ viết tắt vẽ bằng CSS: trang trí, không tính vào tên truy cập của nút chứa avatar (WCAG 2.5.3) */}
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh qua /api/files có kiểm tra quyền */}
      {src ? <img src={src} alt="" className="size-full object-cover" /> : <span data-initials={initials(name)} className="before:content-[attr(data-initials)]" />}
    </span>
  )
}
