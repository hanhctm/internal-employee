import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { getEmployeeProfile } from '@/server/services/employees'
import { getCurrentAddress } from '@/server/services/identity'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardTitle } from '@/components/ui/card'
import { LinkTabs } from '@/components/ui/tabs'
import { DependentsSection, EmptyTab, IdentitySection, InfoSection, ProfileHeader, UnionsSection } from '@/components/employees/profile-sections'
import { ContactForm } from '@/components/employees/contact-form'
import { RatingHistory } from '@/components/ratings/rating-history'
import { TripHistory } from '@/components/trips/trip-history'
import { AwardHistory } from '@/components/awards/award-history'
import { employeeTrips } from '@/server/services/trips'
import { employeeAwards } from '@/server/services/awards'
import { employeeRatings } from '@/server/services/ratings'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Hồ sơ của tôi' }

const TABS = [
  { key: 'info', label: 'Thông tin' },
  { key: 'identity', label: 'Giấy tờ & địa chỉ' },
  { key: 'dependents', label: 'Thân nhân' },
  { key: 'unions', label: 'Đoàn thể' },
  { key: 'trips', label: 'Công tác' },
  { key: 'awards', label: 'Thành tích' },
  { key: 'ratings', label: 'Xếp loại' },
] as const

export default async function MyProfilePage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor()
  const sp = await searchParams
  if (!actor.employeeId)
    return (
      <div className="space-y-6">
        <PageHeader title="Hồ sơ của tôi" />
        <EmptyTab text="Tài khoản của bạn chưa gắn với hồ sơ nhân viên." />
      </div>
    )
  const id = actor.employeeId
  const p = await getEmployeeProfile(actor, id)
  const tab = TABS.find((t) => t.key === str(sp.tab))?.key ?? 'info'
  const returnTo = str(sp.return) === '/welcome' ? '/welcome' : null
  const qs = (k: string) => `/me/profile?tab=${k}${returnTo ? '&return=/welcome' : ''}`
  const e = p.emp
  const identity = tab === 'info' ? await getCurrentAddress(actor, id) : null
  return (
    <div className="space-y-6">
      <ProfileHeader p={p} />
      <LinkTabs active={tab} tabs={TABS.map((t) => ({ key: t.key, label: t.label, href: qs(t.key) }))} />
      {tab === 'info' ? (
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <div>
              <CardTitle>Liên lạc và nơi ở hiện tại</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">Lưu là có hiệu lực ngay, không cần duyệt.</p>
            </div>
            <ContactForm
              employeeId={id}
              hasIdentity={!!identity}
              returnTo={returnTo}
              initial={{
                phone: e.phone,
                phoneSecondary: e.phoneSecondary ?? '',
                emailPersonal: e.emailPersonal ?? '',
                emergencyContactName: e.emergencyContactName ?? '',
                emergencyContactPhone: e.emergencyContactPhone ?? '',
                currentAddressLine: identity?.currentAddressLine ?? '',
                currentWard: identity?.currentWard ?? '',
                currentProvince: identity?.currentProvince ?? '',
              }}
            />
          </Card>
          <InfoSection p={p} />
        </div>
      ) : null}
      {tab === 'identity' ? <IdentitySection actor={actor} employeeId={id} mode="self" /> : null}
      {tab === 'dependents' ? <DependentsSection actor={actor} employeeId={id} mode="self" /> : null}
      {tab === 'unions' ? <UnionsSection actor={actor} employeeId={id} gender={e.gender} mode="view" /> : null}
      {tab === 'trips' ? <TripHistory items={await employeeTrips(actor, id)} linkToTrip={false} emptyText="Bạn chưa có chuyến công tác nước ngoài." /> : null}
      {tab === 'awards' ? <AwardHistory items={await employeeAwards(actor, id)} emptyText="Chưa có thành tích, khen thưởng." /> : null}
      {tab === 'ratings' ? <RatingHistory items={await employeeRatings(id)} /> : null}
    </div>
  )
}
