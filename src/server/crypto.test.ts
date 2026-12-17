import { beforeAll, describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { decrypt, decryptFile, encrypt, encryptFile, hmac, last4 } from './crypto'

beforeAll(() => {
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('base64')
  process.env.DATA_HASH_PEPPER = 'pepper-test'
})

describe('crypto', () => {
  it('mã hóa rồi giải mã ra đúng', () => {
    const enc = encrypt('079090001234')
    expect(Buffer.from(enc).toString('utf8')).not.toContain('079090001234')
    expect(decrypt(enc)).toBe('079090001234')
  })
  it('hai lần mã hóa cùng giá trị cho kết quả khác nhau (IV ngẫu nhiên)', () => {
    expect(Buffer.compare(Buffer.from(encrypt('a')), Buffer.from(encrypt('a')))).not.toBe(0)
  })
  it('đổi 1 byte ciphertext thì giải mã báo lỗi', () => {
    const enc = Buffer.from(encrypt('079090001234'))
    enc[enc.length - 1] = enc[enc.length - 1]! ^ 0xff
    expect(() => decrypt(enc)).toThrow()
  })
  it('mã hóa file', () => {
    const buf = randomBytes(2048)
    expect(Buffer.compare(decryptFile(encryptFile(buf)), buf)).toBe(0)
  })
  it('hmac ổn định, last4', () => {
    expect(Buffer.from(hmac('079090001234')).equals(Buffer.from(hmac(' 079090001234 ')))).toBe(true)
    expect(last4('079090001234')).toBe('1234')
  })
})
