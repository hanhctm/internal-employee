import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Pencil } from 'lucide-react'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { getEmployeeProfile, orgUnitOptions } from '@/server/services/employees'
import { fileMeta } from '@/server/services/files'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LinkTabs } from '@/components/ui/tabs'
import { AttendanceTab } from '@/components/attendance/attendance-tab'
import { DependentsSection, HistorySection, IdentitySection, InfoSection, ProfileHeader, UnionsSection } from '@/components/employees/profile-sections'
import { EmployeeForm } from '@/components/employees/employee-form'
import { MarkLeftDialog } from '@/components/employees/profile-actions'
import { RatingHistory } from '@/components/ratings/rating-history'
import { TripHistory } from '@/components/trips/trip-history'
import { AwardHistory } from '@/components/awards/award-history'
import { employeeTrips } from '@/server/services/trips'
import { employeeAwards } from '@/server/services/awards'
import { employeeRatings } from '@/server/services/ratings'
import { dateKeyOfDbDate } from '@/lib/time'
import { pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Hồ sơ nhân viên' }

const TABS = [
  { key: 'info', label: 'Thông tin' },
  { key: 'identity', label: 'Giấy tờ & địa chỉ', sensitive: true },
  { key: 'dependents', label: 'Thân nhân', sensitive: true },
  { key: 'unions', label: 'Đoàn thể' },
  { key: 'trips', label: 'Công tác' },
  { key: 'awards', label: 'Thành tích' },
  { key: 'ratings', label: 'Xếp loại' },
  { key: 'attendance', label: 'Chấm công' },
  { key: 'history', label: 'Lịch sử', sensitive: true },
] as const

export default async function EmployeePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR', 'LEADER', 'MANAGER'] })
  const { id } = await params
  const sp = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  let p: Awaited<ReturnType<typeof getEmployeeProfile>>
  try {
    p = await getEmployeeProfile(actor, id)
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  if (p.access.self) redirect('/me/profile')
  const tabs = TABS.filter((t) => !('sensitive' in t) || p.access.sensitive)
  const tab = tabs.find((t) => t.key === str(sp.tab))?.key ?? 'info'
  const mode = p.access.canEdit ? 'hr' : 'view'
  const editing = tab === 'info' && str(sp.edit) === '1' && p.access.canEdit
  const e = p.emp
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Nhân viên', href: '/employees' }, { label: e.fullName }]} />
      <ProfileHeader
        p={p}
        actions={
          p.access.canEdit && e.status === 'ACTIVE' ? (
            <>
              {!editing ? (
                <Button variant="outline" asChild>
                  <Link href={`/employees/${id}?tab=info&edit=1`}>
                    <Pencil strokeWidth={1.75} /> Sửa hồ sơ
                  </Link>
                </Button>
              ) : null}
              <MarkLeftDialog employeeId={id} name={e.fullName} />
            </>
          ) : null
        }
      />
      <LinkTabs active={tab} tabs={tabs.map((t) => ({ key: t.key, label: t.label, href: `/employees/${id}?tab=${t.key}` }))} />
      {tab === 'info' && editing ? (
        <Card className="p-6">
          <EmployeeForm
            id={id}
            units={await orgUnitOptions()}
            avatar={await fileMeta(actor, e.avatarFileId)}
            initial={{
              code: e.code,
              attendanceCode: e.attendanceCode ?? '',
              fullName: e.fullName,
              dob: dateKeyOfDbDate(e.dob),
              gender: e.gender,
              orgUnitId: e.orgUnitId,
              position: e.position,
              phone: e.phone,
              phoneSecondary: e.phoneSecondary ?? '',
              emailWork: e.emailWork,
              emailPersonal: e.emailPersonal ?? '',
              emergencyContactName: e.emergencyContactName ?? '',
              emergencyContactPhone: e.emergencyContactPhone ?? '',
              hireDate: dateKeyOfDbDate(e.hireDate),
              socialInsuranceNo: e.socialInsuranceNo ?? '',
              healthFacility: e.healthFacility ?? '',
              avatarFileId: e.avatarFileId,
            }}
          />
        </Card>
      ) : null}
      {tab === 'info' && !editing ? <InfoSection p={p} /> : null}
      {tab === 'identity' ? <IdentitySection actor={actor} employeeId={id} mode={mode} /> : null}
      {tab === 'dependents' ? <DependentsSection actor={actor} employeeId={id} mode={mode} /> : null}
      {tab === 'unions' ? <UnionsSection actor={actor} employeeId={id} gender={e.gender} mode={mode} /> : null}
      {tab === 'trips' ? <TripHistory items={await employeeTrips(actor, id)} linkToTrip={actor.roles.has('HR') || actor.roles.has('LEADER')} emptyText="Chưa có chuyến công tác nước ngoài." /> : null}
      {tab === 'awards' ? <AwardHistory items={await employeeAwards(actor, id)} emptyText="Chưa có thành tích, khen thưởng." /> : null}
      {tab === 'ratings' ? <RatingHistory items={await employeeRatings(id)} /> : null}
      {tab === 'attendance' ? <AttendanceTab actor={actor} employeeId={id} month={str(sp.month)} /> : null}
      {tab === 'history' ? <HistorySection actor={actor} employeeId={id} page={pageOf(sp.page)} hrefFor={(pg) => `/employees/${id}?tab=history&page=${pg}`} /> : null}
    </div>
  )
}
