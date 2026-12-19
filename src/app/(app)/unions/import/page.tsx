import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { importMembershipsAction, previewMembershipImportAction } from '@/server/actions/unions'
import { PageHeader } from '@/components/layout/page-header'
import { SimpleImportWizard } from '@/components/simple-import-wizard'

export const metadata: Metadata = { title: 'Nhập đoàn thể từ Excel' }

/** PRD 8.2 bước 1 — chuyển đổi danh sách đoàn viên, công đoàn viên, hội viên, Đảng viên từ file Excel hiện có. */
export default async function ImportUnionsPage() {
  await requirePageActor({ roles: ['HR'] })
  return (
    <div className="space-y-6">
      <PageHeader title="Nhập đoàn thể từ Excel" crumbs={[{ label: 'Đoàn thể', href: '/unions' }, { label: 'Nhập từ Excel' }]} />
      <SimpleImportWizard
        id="union-imp-file"
        templateHref="/api/templates/unions.xlsx"
        fileLabel="File danh sách thành viên"
        hint="Mỗi dòng là một người trong một tổ chức. File mẫu có sheet hướng dẫn và danh mục mã tổ chức. Người đã là thành viên được bỏ qua, nên nhập lại cùng file không tạo trùng."
        detailHeader="Tổ chức"
        createdLabel="tư cách thành viên được thêm"
        doneHref="/unions"
        doneLabel="Về Đoàn thể"
        preview={previewMembershipImportAction}
        commit={importMembershipsAction}
      />
    </div>
  )
}
