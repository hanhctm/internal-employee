'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { ExplanationForm } from './explanation-form'
import type { UploadedFile } from '@/components/file-dropzone'

type Reason = { code: string; name: string; requiresActualTime: boolean }

/** Chế độ xem giải trình đã gửi + nút “Sửa” (cho đến khi quản lý duyệt). */
export function SubmittedExplanation({
  id,
  reasons,
  initial,
  firstInHHmm,
  canEdit,
  children,
}: {
  id: string
  reasons: Reason[]
  initial: { reasonCode: string; content: string; actualInTime: string; evidence: UploadedFile | null }
  firstInHHmm: string
  canEdit: boolean
  children: React.ReactNode
}) {
  const [editing, setEditing] = React.useState(false)
  if (editing) return <ExplanationForm id={id} reasons={reasons} initial={initial} firstInHHmm={firstInHHmm} editing onCancel={() => setEditing(false)} />
  return (
    <div className="space-y-4">
      {children}
      {canEdit ? (
        <Button variant="outline" onClick={() => setEditing(true)}>
          Sửa giải trình
        </Button>
      ) : null}
    </div>
  )
}
