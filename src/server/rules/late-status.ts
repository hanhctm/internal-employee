export type LateStatus = 'PENDING' | 'SUBMITTED' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'MAKEUP_PENDING' | 'MADE_UP' | 'CANCELLED'
export type LateEvent =
  | 'SUBMIT'
  | 'ACCEPT'
  | 'REJECT'
  | 'EXPIRE'
  | 'START_MAKEUP'
  | 'MAKEUP_DONE'
  | 'CANCEL'

/** Máy trạng thái lượt đi trễ — App Flow 5.1. MAKEUP_FAILED xử lý bằng revertFromMakeup(). */
const TABLE: Record<LateEvent, Partial<Record<LateStatus, LateStatus>>> = {
  SUBMIT: { PENDING: 'SUBMITTED', SUBMITTED: 'SUBMITTED' },
  ACCEPT: { SUBMITTED: 'ACCEPTED' },
  REJECT: { SUBMITTED: 'REJECTED' },
  EXPIRE: { PENDING: 'EXPIRED' },
  START_MAKEUP: { PENDING: 'MAKEUP_PENDING', SUBMITTED: 'MAKEUP_PENDING', REJECTED: 'MAKEUP_PENDING', EXPIRED: 'MAKEUP_PENDING' },
  MAKEUP_DONE: { MAKEUP_PENDING: 'MADE_UP' },
  CANCEL: { PENDING: 'CANCELLED', SUBMITTED: 'CANCELLED', REJECTED: 'CANCELLED', EXPIRED: 'CANCELLED' },
}

export class InvalidTransitionError extends Error {
  constructor(from: LateStatus, event: LateEvent) {
    super(`Không thể chuyển lượt trễ từ trạng thái ${from} bằng thao tác ${event}`)
  }
}

export function transition(from: LateStatus, event: LateEvent): LateStatus {
  const to = TABLE[event][from]
  if (!to) throw new InvalidTransitionError(from, event)
  return to
}

export function canTransition(from: LateStatus, event: LateEvent): boolean {
  return TABLE[event][from] != null
}

/**
 * Công bù bị từ chối / không đạt / hủy: lượt trễ về trạng thái trước khi đăng ký bù;
 * nếu đó là PENDING mà hạn đã qua (tính cả thời gian còn lại đã dừng) → EXPIRED.
 */
export function revertFromMakeup(statusBefore: LateStatus | null, newDueAt: Date, now: Date): LateStatus {
  const before = statusBefore ?? 'PENDING'
  if (before === 'PENDING' && newDueAt <= now) return 'EXPIRED'
  return before
}

export const COUNTS_TOWARD_THRESHOLD: readonly LateStatus[] = ['REJECTED', 'EXPIRED']
