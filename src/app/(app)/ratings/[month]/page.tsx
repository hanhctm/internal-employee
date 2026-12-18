import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { ratingBoard } from '@/server/services/ratings'
import { PageHeader } from '@/components/layout/page-header'
import { RatingBoard } from '@/components/ratings/rating-board'
import { fmtMonth } from '@/lib/time'

export const metadata: Metadata = { title: 'Bảng xếp loại tháng' }

export default async function RatingBoardPage({ params }: { params: Promise<{ month: string }> }) {
  const actor = await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  const { month } = await params
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) notFound()
  let data: Awaited<ReturnType<typeof ratingBoard>>
  try {
    data = await ratingBoard(actor, month)
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Xếp loại tháng ${fmtMonth(month)}`}
        crumbs={[{ label: 'Xếp loại tháng', href: '/ratings' }, { label: fmtMonth(month) }]}
        description="Mỗi dòng có gợi ý từ dữ liệu công (di chuột vào gợi ý để xem lý do). Chọn C hoặc khác gợi ý thì bắt buộc ghi nhận xét."
      />
      <RatingBoard data={data} />
    </div>
  )
}
