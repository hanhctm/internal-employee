import { describe, expect, it } from 'vitest'
import { revertFromMakeup, transition } from './late-status'

describe('late status', () => {
  it('luồng chuẩn', () => {
    expect(transition('PENDING', 'SUBMIT')).toBe('SUBMITTED')
    expect(transition('SUBMITTED', 'ACCEPT')).toBe('ACCEPTED')
    expect(transition('SUBMITTED', 'REJECT')).toBe('REJECTED')
    expect(transition('PENDING', 'EXPIRE')).toBe('EXPIRED')
    expect(transition('REJECTED', 'START_MAKEUP')).toBe('MAKEUP_PENDING')
    expect(transition('MAKEUP_PENDING', 'MAKEUP_DONE')).toBe('MADE_UP')
  })
  it('chuyển không hợp lệ ném lỗi', () => {
    expect(() => transition('ACCEPTED', 'REJECT')).toThrow()
    expect(() => transition('EXPIRED', 'SUBMIT')).toThrow()
    expect(() => transition('MADE_UP', 'CANCEL')).toThrow()
  })
  it('công bù thất bại → quay lại; PENDING quá hạn → EXPIRED', () => {
    const now = new Date('2027-03-10T03:00:00Z')
    expect(revertFromMakeup('REJECTED', now, now)).toBe('REJECTED')
    expect(revertFromMakeup('PENDING', new Date(now.getTime() + 3600_000), now)).toBe('PENDING')
    expect(revertFromMakeup('PENDING', new Date(now.getTime() - 1), now)).toBe('EXPIRED')
  })
})
