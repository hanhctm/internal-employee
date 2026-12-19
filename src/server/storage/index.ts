import { createReadStream } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Readable } from 'node:stream'

/**
 * Lưu file (Tech Stack 5.1). v1 ghi vào FILE_STORAGE_DIR; nghiệp vụ không đọc/ghi đĩa trực tiếp
 * để sau này đổi sang S3-compatible mà không sửa nghiệp vụ.
 */
function root() {
  return path.resolve(/* turbopackIgnore: true */ process.env.FILE_STORAGE_DIR || './data/files')
}

/** Chặn path traversal: key chỉ gồm category/yyyy/mm/uuid.ext. */
function resolveKey(key: string) {
  if (!/^[a-z-]+\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/.test(key)) throw new Error(`Khóa file không hợp lệ: ${key}`)
  const full = path.join(/* turbopackIgnore: true */ root(), key)
  if (!full.startsWith(root() + path.sep)) throw new Error('Khóa file không hợp lệ')
  return full
}

export async function put(key: string, data: Buffer): Promise<void> {
  const full = resolveKey(key)
  await mkdir(path.dirname(full), { recursive: true })
  await writeFile(full, data, { mode: 0o600 })
}

export async function getStream(key: string): Promise<Readable> {
  const full = resolveKey(key)
  await stat(full)
  return createReadStream(full)
}

export async function getBuffer(key: string): Promise<Buffer> {
  return readFile(resolveKey(key))
}

export async function remove(key: string): Promise<void> {
  await rm(resolveKey(key), { force: true })
}
