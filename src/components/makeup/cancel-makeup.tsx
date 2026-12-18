'use client'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { useAction } from '@/components/use-action'
import { cancelMakeupAction } from '@/server/actions/makeup'

/** Hủy đăng ký công bù khi chưa được duyệt (FR-7.6). */
export function CancelMakeupButton({ id }: { id: string }) {
  const router = useRouter()
  const act = useAction()
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Hủy đăng ký</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hủy đăng ký công bù?</DialogTitle>
          <DialogDescription>Các lượt trễ trong đăng ký trở về trạng thái trước đó (thời hạn giải trình tiếp tục được tính).</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Không</Button>
          </DialogClose>
          <Button variant="destructive" loading={act.pending} onClick={() => act.run(() => cancelMakeupAction(id), { success: 'Đã hủy đăng ký công bù.', onOk: () => router.refresh() })}>
            Hủy đăng ký
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
