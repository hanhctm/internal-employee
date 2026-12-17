'use client'

import { Button } from '@/components/ui/button'
import { ErrorPage } from '@/components/error-page'

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorPage code={`500${error.digest ? ` · mã ${error.digest}` : ''}`} title="Đã có lỗi xảy ra.">
      <Button variant="outline" onClick={() => reset()}>
        Thử lại
      </Button>
    </ErrorPage>
  )
}
