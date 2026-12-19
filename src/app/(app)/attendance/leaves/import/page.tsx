import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { importLeavesAction, previewLeaveImportAction } from '@/server/actions/attendance'
import { PageHeader } from '@/components/layout/page-header'
import { SimpleImportWizard } from '@/components/simple-import-wizard'

export const metadata: Metadata = { title: 'Nhập nghỉ có phép từ Excel' }

export default async function ImportLeavesPage() {
  await requirePageActor({ roles: ['HR'] })
  return (
    <div className="space-y-6">
      <PageHeader title="Nhập nghỉ có phép từ Excel" crumbs={[{ label: 'Nghỉ có phép', href: '/attendance/leaves' }, { label: 'Nhập từ Excel' }]} />
      <SimpleImportWizard
        id="leave-imp-file"
        templateHref="/api/templates/leaves.xlsx"
        fileLabel="File danh sách ngày nghỉ"
        hint="Mỗi dòng là một khoảng nghỉ của một nhân viên. Lượt đi trễ rơi vào ngày nghỉ sẽ tự hủy. Dòng giống hệt khoảng nghỉ đã có được bỏ qua."
        detailHeader="Khoảng nghỉ"
        createdLabel="khoảng nghỉ được thêm"
        doneHref="/attendance/leaves"
        doneLabel="Về Nghỉ có phép"
        preview={previewLeaveImportAction}
        commit={importLeavesAction}
      />
    </div>
  )
}
