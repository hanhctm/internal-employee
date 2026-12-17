'use client'

import { Button } from '@/components/ui/button'

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center">
      <p className="font-mono text-sm text-muted-foreground">500{error.digest ? ` · mã ${error.digest}` : ''}</p>
      <h1 className="text-xl font-semibold">Đã có lỗi xảy ra.</h1>
      <p className="text-sm text-muted-foreground">Nếu lỗi lặp lại, gửi mã lỗi trên cho bộ phận CNTT.</p>
      <Button variant="outline" onClick={() => reset()}>
        Thử lại
      </Button>
    </div>
  )
}
