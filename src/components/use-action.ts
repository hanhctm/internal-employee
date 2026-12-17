'use client'

import * as React from 'react'
import { toast } from 'sonner'
import type { ActionResult } from '@/server/actions/_run'

/** Gọi Server Action trong transition: toast kết quả, giữ lỗi theo trường. */
export function useAction() {
  const [pending, start] = React.useTransition()
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const run = React.useCallback(<T,>(fn: () => Promise<ActionResult<T>>, opts: { success?: string; onOk?: (data: T) => void; onError?: (msg: string) => void } = {}) => {
    start(async () => {
      const r = await fn()
      if (r.ok) {
        setErrors({})
        if (opts.success) toast.success(opts.success)
        opts.onOk?.(r.data)
      } else {
        setErrors(r.fieldErrors ?? {})
        toast.error(r.error)
        opts.onError?.(r.error)
      }
    })
  }, [])
  return { pending, errors, setErrors, run }
}
