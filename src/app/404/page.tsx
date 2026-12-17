import type { Metadata } from 'next'
import { ErrorPage } from '@/components/error-page'

export const metadata: Metadata = { title: 'Không tìm thấy' }

export default function NotFoundRoute() {
  return <ErrorPage code="404" title="Không tìm thấy trang." />
}
