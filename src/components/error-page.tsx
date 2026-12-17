import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { LogoMark } from '@/components/logo'

export function ErrorPage({ code, title, children }: { code: string; title: string; children?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface px-4 text-center">
      <LogoMark className="size-10" />
      <p className="font-mono text-sm text-muted-foreground">{code}</p>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {children}
        <Link href="/dashboard" className={buttonVariants()}>
          Về Tổng quan
        </Link>
      </div>
    </main>
  )
}
