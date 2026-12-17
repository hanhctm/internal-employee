import type { Metadata } from 'next'
import { ErrorPage } from '@/components/error-page'

export const metadata: Metadata = { title: 'Không có quyền' }

export default function ForbiddenPage() {
  return <ErrorPage code="403" title="Bạn không có quyền xem nội dung này." />
}
