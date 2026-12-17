import { requireApiActor, requestIp } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { readFileFor } from '@/server/services/files'
import { logError } from '@/server/log'

const INLINE = new Set(['image/jpeg', 'image/png', 'application/pdf'])

/** GET /api/files/[id] — kiểm tra quyền theo thực thể sở hữu, audit file nhạy cảm. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireApiActor()
  if (actor instanceof Response) return actor
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: 'Không tìm thấy' }, { status: 404 })
  try {
    const f = await readFileFor(actor, id, await requestIp())
    const download = new URL(request.url).searchParams.has('download') || !INLINE.has(f.mimeType)
    return new Response(new Uint8Array(f.data), {
      headers: {
        'content-type': f.mimeType,
        'content-length': String(f.data.length),
        'content-disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  } catch (e) {
    // 403 và 404 trả cùng thông điệp để không lộ bản ghi có tồn tại hay không
    if (e instanceof ForbiddenError || e instanceof NotFoundError) return Response.json({ error: 'Không tìm thấy hoặc không có quyền' }, { status: e instanceof ForbiddenError ? 403 : 404 })
    logError('api/files/[id]', e)
    return Response.json({ error: 'Lỗi tải file' }, { status: 500 })
  }
}
