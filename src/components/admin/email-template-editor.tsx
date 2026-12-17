'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { previewEmailTemplateAction, sendTestEmailAction, updateEmailTemplateAction } from '@/server/actions/email-admin'

type Tpl = { code: string; name: string; variables: string[]; subject: string; intro: string; defaultSubject: string; defaultIntro: string }

export function EmailTemplateEditor({ tpl }: { tpl: Tpl }) {
  const [open, setOpen] = React.useState(false)
  const [subject, setSubject] = React.useState(tpl.subject)
  const [intro, setIntro] = React.useState(tpl.intro)
  const [html, setHtml] = React.useState<string | null>(null)
  const [fe, setFe] = React.useState<Record<string, string>>({})
  const [pending, start] = React.useTransition()

  const preview = React.useCallback(async (s: string, i: string) => {
    const r = await previewEmailTemplateAction({ code: tpl.code, subject: s, intro: i })
    if (r.ok) setHtml(r.data.html)
  }, [tpl.code])

  React.useEffect(() => {
    if (!open) return
    const t = setTimeout(() => void preview(subject, intro), 400)
    return () => clearTimeout(t)
  }, [open, subject, intro, preview])

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Sửa
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="sm:w-[880px] sm:max-w-[95vw]">
          <SheetHeader>
            <SheetTitle>{tpl.name}</SheetTitle>
            <SheetDescription>
              Mã mẫu <code className="font-mono">{tpl.code}</code>. Biến dùng được: {tpl.variables.map((v) => `{{${v}}}`).join(', ')}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <Field label="Tiêu đề" htmlFor={`s-${tpl.code}`} required error={fe.subject}>
                <Input id={`s-${tpl.code}`} value={subject} onChange={(e) => setSubject(e.target.value)} />
              </Field>
              <Field label="Đoạn nội dung chính" htmlFor={`i-${tpl.code}`} required error={fe.intro} hint="Khung mail, nút bấm và chân trang cố định, không sửa ở đây.">
                <Textarea id={`i-${tpl.code}`} rows={8} value={intro} onChange={(e) => setIntro(e.target.value)} />
              </Field>
              <Button
                variant="link"
                className="h-auto px-0"
                onClick={() => {
                  setSubject(tpl.defaultSubject)
                  setIntro(tpl.defaultIntro)
                }}
              >
                Khôi phục nội dung mặc định
              </Button>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Xem trước (dữ liệu mẫu)</p>
              <iframe title="Xem trước mail" sandbox="" srcDoc={html ?? ''} className="h-[520px] w-full rounded-md border border-border bg-white" />
            </div>
          </SheetBody>
          <SheetFooter>
            <Button
              variant="outline"
              onClick={() =>
                start(async () => {
                  const r = await sendTestEmailAction(tpl.code)
                  if (r.ok) toast.success('Đã gửi mail thử tới email của bạn (theo nội dung đã lưu).')
                  else toast.error(r.error)
                })
              }
            >
              Gửi thử cho tôi
            </Button>
            <Button
              loading={pending}
              onClick={() =>
                start(async () => {
                  const r = await updateEmailTemplateAction({ code: tpl.code, subject, intro })
                  if (r.ok) {
                    toast.success('Đã lưu mẫu email.')
                    setFe({})
                    setOpen(false)
                  } else {
                    setFe(r.fieldErrors ?? {})
                    toast.error(r.error)
                  }
                })
              }
            >
              Lưu mẫu
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}

export function RetryEmailButton({ id }: { id: string }) {
  const [pending, start] = React.useTransition()
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const { retryEmailAction } = await import('@/server/actions/email-admin')
          const r = await retryEmailAction(id)
          if (r.ok) toast.success('Đã đưa mail vào hàng đợi gửi lại.')
          else toast.error(r.error)
        })
      }
    >
      Gửi lại
    </Button>
  )
}
