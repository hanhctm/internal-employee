'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/input'
import { useAction } from '@/components/use-action'
import { assignAttendanceCodeAction, getImportStatusAction, retryImportAction } from '@/server/actions/attendance'

/** Poll trạng thái lô mỗi 3 giây cho tới khi Xong / Lỗi rồi tải lại trang (App Flow 6). */
export function ImportPoller({ id, status }: { id: string; status: string }) {
  const router = useRouter()
  React.useEffect(() => {
    if (status === 'DONE' || status === 'FAILED') return
    const t = setInterval(async () => {
      const r = await getImportStatusAction(id)
      if (r.ok && r.data.status !== status) router.refresh()
    }, 3000)
    return () => clearInterval(t)
  }, [id, status, router])
  return null
}

export function RetryImportButton({ id }: { id: string }) {
  const router = useRouter()
  const act = useAction()
  return (
    <Button variant="outline" loading={act.pending} onClick={() => act.run(() => retryImportAction(id), { success: 'Đã đưa lô vào hàng đợi lại.', onOk: () => router.refresh() })}>
      Chạy lại
    </Button>
  )
}

/** Gán mã chấm công chưa khớp cho một nhân viên chưa có mã. */
export function AssignCode({ code, employees }: { code: string; employees: { id: string; code: string; fullName: string }[] }) {
  const [employeeId, setEmployeeId] = React.useState('')
  const [done, setDone] = React.useState<string | null>(null)
  const act = useAction()
  if (done) return <span className="text-sm text-success-foreground">Đã gán cho {done}. Nhập lại file để lấy dữ liệu của mã này.</span>
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label={`Gán mã ${code} cho`} htmlFor={`ac-${code}`} className="min-w-60" error={act.errors.attendanceCode}>
        <NativeSelect id={`ac-${code}`} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">Chọn nhân viên chưa có mã…</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.code} · {e.fullName}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Button
        size="sm"
        disabled={!employeeId}
        loading={act.pending}
        onClick={() =>
          act.run(() => assignAttendanceCodeAction({ employeeId, attendanceCode: code }), {
            success: 'Đã gán mã chấm công.',
            onOk: () => setDone(employees.find((e) => e.id === employeeId)?.fullName ?? ''),
          })
        }
      >
        Gán
      </Button>
    </div>
  )
}
