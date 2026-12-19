import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { getRules } from '@/server/services/rules'
import { PageHeader } from '@/components/layout/page-header'
import { LinkTabs } from '@/components/ui/tabs'
import { ROLE_LABEL, type Role } from '@/lib/constants'
import { helpGuides } from '@/lib/help'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Hướng dẫn sử dụng' }

/** Thứ tự chọn tab mặc định: vai trò có nhiều việc nhất trước. */
const DEFAULT_ORDER: Role[] = ['HR', 'MANAGER', 'LEADER', 'ADMIN', 'EMPLOYEE']
const TAB_ORDER: Role[] = ['EMPLOYEE', 'MANAGER', 'HR', 'LEADER', 'ADMIN']

export default async function HelpPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor()
  const guides = helpGuides(await getRules())
  const mine = TAB_ORDER.filter((r) => actor.roles.has(r) && guides.some((g) => g.role === r))
  const asked = str((await searchParams).role) as Role
  const active = mine.includes(asked) ? asked : (DEFAULT_ORDER.find((r) => mine.includes(r)) ?? mine[0])
  const guide = guides.find((g) => g.role === active)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Hướng dẫn sử dụng" crumbs={[{ label: 'Tổng quan', href: '/dashboard' }, { label: 'Hướng dẫn sử dụng' }]}>
        {mine.length > 1 ? (
          <LinkTabs active={active ?? ''} tabs={mine.map((r) => ({ key: r, label: ROLE_LABEL[r], href: `/help?role=${r}` }))} />
        ) : null}
      </PageHeader>

      {guide ? (
        <article className="space-y-5" aria-labelledby="help-title">
          <div>
            <h2 id="help-title" className="text-lg font-semibold">
              {ROLE_LABEL[guide.role]}
            </h2>
            <p className="text-sm text-muted-foreground">{guide.intro}</p>
          </div>
          {guide.sections.map((s, i) => (
            <section key={s.title} className="rounded-lg border border-border bg-card p-4" aria-labelledby={`help-s${i}`}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h3 id={`help-s${i}`} className="font-medium">
                  {s.title}
                </h3>
                {s.href ? (
                  <Link href={s.href} className="text-sm text-primary underline underline-offset-4">
                    Mở trang
                  </Link>
                ) : null}
              </div>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
                {s.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          ))}
        </article>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có hướng dẫn cho tài khoản này.</p>
      )}

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        Cần hỗ trợ: phòng Nhân sự cho câu hỏi nghiệp vụ (chấm công, xếp loại, hồ sơ); bộ phận CNTT cho tài khoản, mật khẩu và lỗi hệ thống.
      </p>
    </div>
  )
}
