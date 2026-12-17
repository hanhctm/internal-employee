'use server'

import { revalidatePath } from 'next/cache'
import { z } from '@/lib/schemas'
import * as svc from '@/server/services/email-admin'
import { runAction } from './_run'

const tpl = z.object({
  code: z.string().min(1),
  subject: z.string().trim().min(3, 'Vui lòng nhập tiêu đề.').max(200),
  intro: z.string().trim().min(10, 'Vui lòng nhập nội dung.').max(2000),
})

export async function updateEmailTemplateAction(input: unknown) {
  return runAction(tpl, input, async (actor, d) => {
    await svc.updateTemplate(actor, d)
    revalidatePath('/admin/email-templates')
    return null
  }, { roles: ['ADMIN'] })
}

export async function previewEmailTemplateAction(input: unknown) {
  return runAction(tpl, input, async (actor, d) => {
    const r = await svc.previewTemplate(actor, d)
    return { subject: r.subject, html: r.html }
  }, { roles: ['ADMIN'] })
}

export async function sendTestEmailAction(code: string) {
  return runAction(z.string().min(1), code, async (actor, c) => {
    await svc.sendTestEmail(actor, c)
    return null
  }, { roles: ['ADMIN'] })
}

export async function retryEmailAction(id: string) {
  return runAction(z.string().uuid(), id, async (actor, eid) => {
    await svc.retryEmail(actor, eid)
    revalidatePath('/admin/email-outbox')
    return null
  }, { roles: ['ADMIN'] })
}
