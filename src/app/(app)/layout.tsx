import { redirect } from 'next/navigation'
import { getActor } from '@/server/auth'
import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/topbar'
import { visibleNavKeys } from '@/components/layout/nav'
import { inboxCount } from '@/server/services/inbox'
import { NotificationBell } from '@/components/layout/notification-bell'
import { EmployeeSearch } from '@/components/layout/employee-search'
import { hasRole } from '@/server/actor'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor()
  if (!actor) redirect('/login')
  const forceMode = actor.mustChangePassword
  const keys = forceMode ? [] : visibleNavKeys([...actor.roles], actor.unionOfficerOf.length > 0)
  const counts: Record<string, number> = forceMode ? {} : { inbox: await inboxCount(actor) }
  const user = {
    name: actor.name,
    code: actor.employeeCode,
    unit: actor.orgUnitName,
    avatarUrl: actor.avatarFileId ? `/api/files/${actor.avatarFileId}` : null,
    hasEmployee: Boolean(actor.employeeId),
  }
  return (
    <div className="min-h-dvh bg-background">
      {forceMode ? null : <Sidebar keys={keys} counts={counts} />}
      <div className={forceMode ? '' : 'lg:pl-[248px]'}>
        <TopBar user={user} keys={keys} counts={counts} forceMode={forceMode} bell={<NotificationBell />} search={hasRole(actor, 'MANAGER', 'HR', 'LEADER') ? <EmployeeSearch /> : null} />
        <main id="main" className="mx-auto w-full max-w-[1440px] p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
