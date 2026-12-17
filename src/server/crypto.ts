import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

/**
 * Mã hóa trường nhạy cảm (CCCD, số định danh thân nhân, số hộ chiếu, số thẻ Đảng, ảnh CCCD).
 * AES-256-GCM, IV 12 byte ngẫu nhiên; định dạng lưu: iv(12) | tag(16) | ciphertext.
 */
const IV_LEN = 12
const TAG_LEN = 16

function key(): Buffer {
  const raw = process.env.DATA_ENCRYPTION_KEY
  if (!raw) throw new Error('Thiếu biến môi trường DATA_ENCRYPTION_KEY')
  const k = Buffer.from(raw, 'base64')
  if (k.length !== 32) throw new Error('DATA_ENCRYPTION_KEY phải là 32 byte mã hóa base64')
  return k
}

export function encryptBuffer(plain: Buffer): Buffer {
  const iv = randomBytes(IV_LEN)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(plain), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), enc])
}

export function decryptBuffer(data: Uint8Array): Buffer {
  const buf = Buffer.from(data)
  if (buf.length < IV_LEN + TAG_LEN) throw new Error('Dữ liệu mã hóa không hợp lệ')
  const iv = buf.subarray(0, IV_LEN)
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN)
  const decipher = createDecipheriv('aes-256-gcm', key(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(buf.subarray(IV_LEN + TAG_LEN)), decipher.final()])
}

export function encrypt(text: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(encryptBuffer(Buffer.from(text, 'utf8')))
}

export function decrypt(bytes: Uint8Array): string {
  return decryptBuffer(bytes).toString('utf8')
}

export const encryptFile = encryptBuffer
export const decryptFile = decryptBuffer

/** HMAC-SHA256 có pepper — dùng kiểm tra trùng CCCD mà không lưu số rõ. */
export function hmac(text: string): Uint8Array<ArrayBuffer> {
  const pepper = process.env.DATA_HASH_PEPPER
  if (!pepper) throw new Error('Thiếu biến môi trường DATA_HASH_PEPPER')
  return new Uint8Array(createHmac('sha256', pepper).update(text.trim()).digest())
}

export function last4(text: string): string {
  return text.trim().slice(-4).padStart(4, '0')
}

/** Che số: 079090001234 → 0790****1234 */
export function maskNumber(last: string | null | undefined, prefix = '0790', hiddenLen = 4): string {
  if (!last) return '—'
  return `${prefix.slice(0, 4)}${'*'.repeat(hiddenLen)}${last}`
}

export function encryptJson(value: unknown): Uint8Array<ArrayBuffer> {
  return encrypt(JSON.stringify(value))
}
export function decryptJson<T>(bytes: Uint8Array): T {
  return JSON.parse(decrypt(bytes)) as T
}
