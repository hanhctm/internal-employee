import { createHash, randomUUID } from 'node:crypto'
import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { decryptFile, encryptFile } from '@/server/crypto'
import * as storage from '@/server/storage'
import { BusinessError, ForbiddenError, NotFoundError, hasPermission, hasRole, type Actor } from '@/server/actor'
import { todayKey } from '@/lib/time'

export type FileKind = 'jpg' | 'png' | 'pdf' | 'docx' | 'xlsx' | 'csv'
export type FileCategory = 'avatar' | 'cccd' | 'evidence' | 'makeup-plan' | 'decision' | 'trip-report' | 'import'

/** Tech Stack 5.2 + Backend Schema 9. */
export const CATEGORY_RULES: Record<FileCategory, { kinds: FileKind[]; maxMb: number; encrypt: boolean; sensitive: boolean; label: string }> = {
  avatar: { kinds: ['jpg', 'png'], maxMb: 2, encrypt: false, sensitive: false, label: 'JPG, PNG' },
  cccd: { kinds: ['jpg', 'png', 'pdf'], maxMb: 5, encrypt: true, sensitive: true, label: 'JPG, PNG, PDF' },
  evidence: { kinds: ['jpg', 'png', 'pdf'], maxMb: 5, encrypt: false, sensitive: false, label: 'JPG, PNG, PDF' },
  'makeup-plan': { kinds: ['pdf', 'docx', 'xlsx'], maxMb: 10, encrypt: false, sensitive: false, label: 'PDF, DOCX, XLSX' },
  decision: { kinds: ['pdf', 'docx', 'xlsx'], maxMb: 10, encrypt: false, sensitive: false, label: 'PDF, DOCX, XLSX' },
  'trip-report': { kinds: ['pdf', 'docx', 'xlsx'], maxMb: 10, encrypt: false, sensitive: false, label: 'PDF, DOCX, XLSX' },
  import: { kinds: ['xlsx', 'csv'], maxMb: 10, encrypt: false, sensitive: false, label: 'XLSX, CSV' },
}

const MIME: Record<FileKind, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
}

/** Nhận diện loại file theo magic bytes — không tin phần mở rộng. */
export function sniffKind(buf: Buffer, fileName: string): FileKind | 'xls' | null {
  const b = buf
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  if (b.length >= 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf'
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return 'xls'
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) {
    const head = b.subarray(0, Math.min(b.length, 64 * 1024)).toString('latin1')
    if (head.includes('word/')) return 'docx'
    if (head.includes('xl/')) return 'xlsx'
    const ext = fileName.toLowerCase().split('.').pop()
    if (ext === 'docx' || ext === 'xlsx') return ext
    return null
  }
  // CSV: văn bản UTF-8 không có byte NUL
  const ext = fileName.toLowerCase().split('.').pop()
  if (ext === 'csv' && !b.subarray(0, 8192).includes(0)) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(0, 8192))
      return 'csv'
    } catch {
      return null
    }
  }
  return null
}

function extOf(kind: FileKind) {
  return kind === 'jpg' ? 'jpg' : kind
}

/** Lưu file upload sau khi kiểm tra quyền, loại và dung lượng. */
export async function saveUpload(
  actor: Actor,
  input: { category: FileCategory; name: string; data: Buffer; ownerEmployeeId?: string | null },
): Promise<{ id: string; name: string; size: number; mimeType: string }> {
  const rule = CATEGORY_RULES[input.category]
  if (!rule) throw new BusinessError('Loại file không hợp lệ.')
  const owner = input.ownerEmployeeId ?? actor.employeeId
  // Quyền upload: chính mình, hoặc HR cho người khác; quyết định/nhập liệu chỉ HR.
  if ((input.category === 'decision' || input.category === 'import') && !hasRole(actor, 'HR')) throw new ForbiddenError()
  if (owner && owner !== actor.employeeId && !hasRole(actor, 'HR')) throw new ForbiddenError()
  if (input.data.length === 0) throw new BusinessError('File rỗng.')
  if (input.data.length > rule.maxMb * 1024 * 1024) throw new BusinessError(`File vượt quá ${rule.maxMb} MB.`)
  const kind = sniffKind(input.data, input.name)
  if (kind === 'xls') throw new BusinessError('Vui lòng lưu lại file dưới dạng .xlsx hoặc .csv.')
  if (!kind || !rule.kinds.includes(kind)) {
    if (input.category === 'import') throw new BusinessError('Vui lòng lưu lại file dưới dạng .xlsx hoặc .csv.')
    throw new BusinessError(`Chỉ chấp nhận ${rule.label}.`)
  }
  const id = randomUUID()
  const [yyyy, mm] = todayKey().split('-')
  const storageKey = `${input.category}/${yyyy}/${mm}/${id}.${rule.encrypt ? 'bin' : extOf(kind)}`
  const sha256 = createHash('sha256').update(input.data).digest('hex')
  await storage.put(storageKey, rule.encrypt ? encryptFile(input.data) : input.data)
  const originalName = input.name.replace(/[\\/\r\n\0]/g, '_').slice(0, 200) || `file.${extOf(kind)}`
  await db.file.create({
    data: {
      id,
      storageKey,
      originalName,
      mimeType: MIME[kind],
      sizeBytes: input.data.length,
      sha256,
      isEncrypted: rule.encrypt,
      isSensitive: rule.sensitive,
      category: input.category,
      ownerEmployeeId: owner ?? null,
      uploadedBy: actor.userId,
    },
  })
  return { id, name: originalName, size: input.data.length, mimeType: MIME[kind] }
}

/** Quyền tải file theo bản ghi sở hữu (Backend Schema 9). */
export async function canReadFile(actor: Actor, file: { id: string; category: string; ownerEmployeeId: string | null; uploadedBy: string }): Promise<boolean> {
  const me = actor.employeeId
  const isOwner = Boolean(me && file.ownerEmployeeId === me) || file.uploadedBy === actor.userId
  switch (file.category) {
    case 'avatar':
      return true
    case 'cccd':
      return isOwner || (hasRole(actor, 'HR') && hasPermission(actor, 'PII_VIEW'))
    case 'evidence': {
      if (isOwner || hasRole(actor, 'HR')) return true
      if (!me) return false
      return (await db.lateExplanation.count({ where: { evidenceFileId: file.id, lateIncident: { approverEmployeeId: me } } })) > 0
    }
    case 'makeup-plan': {
      if (isOwner || hasRole(actor, 'HR')) return true
      if (!me) return false
      return (await db.makeupRequest.count({ where: { planFileId: file.id, approverEmployeeId: me } })) > 0
    }
    case 'decision': {
      if (hasRole(actor, 'HR', 'LEADER')) return true
      if (!me) return false
      const [aw, tr] = await Promise.all([
        db.award.count({ where: { decisionFileId: file.id, employeeId: me } }),
        db.tripMember.count({ where: { employeeId: me, trip: { decisionFileId: file.id } } }),
      ])
      return aw + tr > 0
    }
    case 'trip-report':
      return isOwner || hasRole(actor, 'HR', 'LEADER')
    case 'import':
      return hasRole(actor, 'HR')
    default:
      return false
  }
}

/** Đọc file để tải về; ghi audit nếu là file nhạy cảm. */
export async function readFileFor(actor: Actor, id: string, ip: string | null) {
  const file = await db.file.findUnique({ where: { id } })
  if (!file) throw new NotFoundError()
  if (!(await canReadFile(actor, file))) throw new ForbiddenError()
  const raw = await storage.getBuffer(file.storageKey)
  const data = file.isEncrypted ? decryptFile(raw) : raw
  if (file.isSensitive) await audit(actor, 'pii.file_download', { type: 'file', id: file.id }, { ip, after: { category: file.category, ownerEmployeeId: file.ownerEmployeeId } })
  return { data, name: file.originalName, mimeType: file.mimeType }
}

/** Lấy thông tin file (đã kiểm tra quyền) để hiển thị tên/dung lượng. */
export async function fileMeta(actor: Actor, id: string | null | undefined) {
  if (!id) return null
  const f = await db.file.findUnique({ where: { id }, select: { id: true, originalName: true, sizeBytes: true, mimeType: true, category: true, ownerEmployeeId: true, uploadedBy: true } })
  if (!f || !(await canReadFile(actor, f))) return null
  return { id: f.id, name: f.originalName, size: f.sizeBytes, mimeType: f.mimeType }
}

/** Kiểm tra file vừa upload thuộc về người gọi và đúng loại (dùng khi gắn file vào bản ghi). */
export async function assertOwnUpload(actor: Actor, fileId: string, category: FileCategory) {
  const f = await db.file.findUnique({ where: { id: fileId }, select: { uploadedBy: true, category: true } })
  if (!f || f.category !== category || (f.uploadedBy !== actor.userId && !hasRole(actor, 'HR'))) throw new BusinessError('File đính kèm không hợp lệ. Vui lòng tải lên lại.')
}
