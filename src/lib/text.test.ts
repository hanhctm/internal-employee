import { describe, expect, it } from 'vitest'
import { unaccent } from './text'

describe('unaccent', () => {
  it('bỏ dấu và đ', () => {
    expect(unaccent('Nguyễn Văn Đạt')).toBe('nguyen van dat')
    expect(unaccent('  TRẦN   Thị  Bình ')).toBe('tran thi binh')
  })
})
