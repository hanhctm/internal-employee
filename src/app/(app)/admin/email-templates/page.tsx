import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { listTemplates } from '@/server/services/email-admin'
import { PageHeader } from '@/components/layout/page-header'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { EmailTemplateEditor } from '@/components/admin/email-template-editor'
import { fmtDateTime } from '@/lib/time'

export const metadata: Metadata = { title: 'Mẫu email' }

export default async function EmailTemplatesPage() {
  const actor = await requirePageActor({ roles: ['ADMIN'] })
  const rows = await listTemplates(actor)
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mẫu email"
        crumbs={[{ label: 'Quản trị' }, { label: 'Mẫu email' }]}
        description="15 mẫu mail tự động. Sửa tiêu đề và đoạn nội dung chính; khung, logo và nút bấm cố định."
      />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Mẫu</TH>
              <TH>Tiêu đề</TH>
              <TH>Sửa lần cuối</TH>
              <TH className="w-20" />
            </TR>
          </THead>
          <TBody>
            {rows.map((t) => (
              <TR key={t.code}>
                <TD>
                  <p className="font-medium">{t.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{t.code}</p>
                </TD>
                <TD className="text-sm">
                  {t.subject}
                  {t.subject !== t.defaultSubject || t.intro !== t.defaultIntro ? (
                    <Badge tone="info" className="ml-2">
                      Đã chỉnh
                    </Badge>
                  ) : null}
                </TD>
                <TD className="text-sm text-muted-foreground">{t.updatedAt ? fmtDateTime(t.updatedAt) : '—'}</TD>
                <TD>
                  <EmailTemplateEditor tpl={t} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  )
}
