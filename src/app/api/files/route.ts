import { requireApiActor } from '@/server/auth'
import { BusinessError, ForbiddenError } from '@/server/actor'
import { CATEGORY_RULES, saveUpload, type FileCategory } from '@/server/services/files'
import { logError } from '@/server/log'

/** POST /api/files (multipart: file, category, ownerEmployeeId?) → { id, name, size } */
export async function POST(request: Request) {
  const actor = await requireApiActor()
  if (actor instanceof Response) return actor
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: 'Không đọc được file tải lên.' }, { status: 400 })
  }
  const file = form.get('file')
  const category = String(form.get('category') ?? '') as FileCategory
  const owner = form.get('ownerEmployeeId')
  if (!(file instanceof File)) return Response.json({ error: 'Chưa chọn file.' }, { status: 400 })
  if (!(category in CATEGORY_RULES)) return Response.json({ error: 'Loại file không hợp lệ.' }, { status: 400 })
  try {
    const saved = await saveUpload(actor, {
      category,
      name: file.name,
      data: Buffer.from(await file.arrayBuffer()),
      ownerEmployeeId: typeof owner === 'string' && owner ? owner : null,
    })
    return Response.json(saved)
  } catch (e) {
    if (e instanceof BusinessError) return Response.json({ error: e.message }, { status: 400 })
    if (e instanceof ForbiddenError) return Response.json({ error: e.message }, { status: 403 })
    logError('api/files', e)
    return Response.json({ error: 'Không lưu được file. Vui lòng thử lại.' }, { status: 500 })
  }
}
