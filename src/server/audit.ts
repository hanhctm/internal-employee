import { db, type Tx } from '@/server/db'

export type AuditActor = { userId: string } | null

/** Trường nhạy cảm: chỉ ghi “đã thay đổi” thay vì giá trị (App Flow 9.3). */
const SENSITIVE = new Set(['cccd', 'cccdEnc', 'cccdHash', 'cardNo', 'cardNoEnc', 'idNumber', 'idNumberEnc', 'passportNo', 'numberEnc', 'password', 'payloadEnc'])

export function redact(obj: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!obj) return null
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE.has(k)) out[k] = '(đã thay đổi)'
    else if (v instanceof Uint8Array) out[k] = '(nhị phân)'
    else if (typeof v === 'bigint') out[k] = v.toString()
    else out[k] = v
  }
  return out
}

/**
 * Ghi nhật ký kiểm toán (chỉ ghi thêm).
 * action dạng module.verb, vd. auth.login, employee.update, pii.view.
 */
export async function audit(
  actor: AuditActor,
  action: string,
  entity: { type: string; id?: string | number | null },
  opts: { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null; ip?: string | null; tx?: Tx } = {},
): Promise<void> {
  const client = opts.tx ?? db
  await client.auditLog.create({
    data: {
      actorUserId: actor?.userId ?? null,
      action,
      entityType: entity.type,
      entityId: entity.id == null ? null : String(entity.id),
      ip: opts.ip ?? null,
      before: (redact(opts.before) ?? undefined) as object | undefined,
      after: (redact(opts.after) ?? undefined) as object | undefined,
    },
  })
}
