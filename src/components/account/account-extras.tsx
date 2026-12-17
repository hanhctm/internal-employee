'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { revokeOtherSessionsAction, setEmailOptOutAction } from '@/server/actions/auth'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/input'

export function RevokeOthersButton({ disabled }: { disabled?: boolean }) {
  const [pending, start] = React.useTransition()
  return (
    <Button
      variant="outline"
      disabled={disabled}
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await revokeOtherSessionsAction()
          if (r.ok) toast.success('Đã đăng xuất các thiết bị khác.')
          else toast.error(r.error)
        })
      }
    >
      Đăng xuất các thiết bị khác
    </Button>
  )
}

export function EmailOptOutToggle({ initial }: { initial: boolean }) {
  const [optOut, setOptOut] = React.useState(initial)
  const [pending, start] = React.useTransition()
  return (
    <label className="flex items-start gap-3 text-sm">
      <Checkbox
        checked={!optOut}
        disabled={pending}
        onChange={(e) => {
          const next = !e.target.checked
          start(async () => {
            const r = await setEmailOptOutAction(next)
            if (r.ok) {
              setOptOut(r.data)
              toast.success('Đã lưu tùy chọn email.')
            } else toast.error(r.error)
          })
        }}
        className="mt-0.5"
      />
      <span>
        <span className="font-medium">Nhận mail thông tin</span>
        <span className="block text-muted-foreground">
          Ví dụ: được ghi nhận thành tích, được thêm vào chuyến công tác. Mail yêu cầu giải trình, cảnh báo và kết quả duyệt luôn được gửi.
        </span>
      </span>
    </label>
  )
}
