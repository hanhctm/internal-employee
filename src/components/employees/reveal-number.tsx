'use client'

import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { revealNumberAction } from '@/server/actions/employees'

/** Số đã che + nút con mắt xem đầy đủ (ghi audit pii.view ở server). */
export function RevealNumber({ masked, employeeId, kind = 'cccd', dependentId, allowed }: { masked: string; employeeId: string; kind?: 'cccd' | 'dependent'; dependentId?: string; allowed: boolean }) {
  const [full, setFull] = React.useState<string | null>(null)
  const [pending, start] = React.useTransition()
  if (!allowed) return <span className="font-mono tabular-nums">{masked}</span>
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono tabular-nums">{full ?? masked}</span>
      <button
        type="button"
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
        aria-label={full ? 'Ẩn số' : 'Xem số đầy đủ'}
        title={full ? 'Ẩn số' : 'Xem số đầy đủ (được ghi nhật ký)'}
        disabled={pending}
        onClick={() => {
          if (full) return setFull(null)
          start(async () => {
            const r = await revealNumberAction({ kind, employeeId, dependentId })
            if (r.ok) setFull(r.data)
            else toast.error(r.error)
          })
        }}
      >
        {full ? <EyeOff className="size-4" strokeWidth={1.75} /> : <Eye className="size-4" strokeWidth={1.75} />}
      </button>
    </span>
  )
}
