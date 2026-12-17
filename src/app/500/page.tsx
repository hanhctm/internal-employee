import type { Metadata } from 'next'
import { ErrorPage } from '@/components/error-page'

export const metadata: Metadata = { title: 'Lỗi hệ thống' }

export default async function ServerErrorPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams
  return (
    <ErrorPage code={`500${code ? ` · mã ${code.slice(0, 16)}` : ''}`} title="Đã có lỗi xảy ra.">
      <p className="w-full text-sm text-muted-foreground">Nếu lỗi lặp lại, gửi mã lỗi trên cho bộ phận CNTT.</p>
    </ErrorPage>
  )
}
