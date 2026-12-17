import { Logo } from '@/components/logo'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <Logo className="justify-center" />
        <div className="rounded-lg border border-border bg-card p-6">{children}</div>
        <p className="text-center text-xs text-muted-foreground">Hệ thống nội bộ — chỉ dành cho cán bộ, nhân viên của đơn vị.</p>
      </div>
    </main>
  )
}
