import { db } from '@/server/db'
import { remove as removeStored } from '@/server/storage'
import { logInfo } from '@/server/log'

/** 02:30 hằng ngày: xóa phiên hết hạn, token hết hạn, thông báo đã đọc > 90 ngày, file nhập liệu > 30 ngày. */
export async function purgeHandler() {
  const now = Date.now()
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } })
  const verifications = await db.verification.deleteMany({ where: { expiresAt: { lt: new Date(now) } } })
  const notifications = await db.notification.deleteMany({ where: { readAt: { lt: new Date(now - 90 * 86_400_000) } } })
  const oldImports = await db.file.findMany({ where: { category: 'import', createdAt: { lt: new Date(now - 30 * 86_400_000) } }, select: { id: true, storageKey: true } })
  for (const f of oldImports) {
    await db.attendanceImport.updateMany({ where: { fileId: f.id }, data: { fileId: null } })
    await removeStored(f.storageKey).catch(() => undefined)
    await db.file.delete({ where: { id: f.id } }).catch(() => undefined)
  }
  logInfo('worker/purge', 'done', { sessions: sessions.count, verifications: verifications.count, notifications: notifications.count, files: oldImports.length })
}
