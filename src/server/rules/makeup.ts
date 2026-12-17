import { addDaysKey, instantAt, type DateKey } from '@/lib/time'

export type PlanSession = { date: DateKey; startMin: number; endMin: number }
export type PlanTarget = { date: DateKey; minutes: number }
export type ShiftWindow = { startMin: number; endMin: number } | null

export type PlanValidation = {
  requiredMinutes: number
  plannedMinutes: number
  shortfall: number
  sessionErrors: (string | null)[]
  errors: string[]
  ok: boolean
}

/**
 * Kiểm tra kế hoạch công bù (PRD FR-7.1, FR-7.2; App Flow 4 — Đăng ký công bù).
 * `regularShiftOn(date)` trả khung ca thường nếu ngày đó là ngày làm việc của nhân viên.
 */
export function validateMakeupPlan(input: {
  targets: readonly PlanTarget[]
  sessions: readonly PlanSession[]
  withinDays: number
  today: DateKey
  regularShiftOn: (date: DateKey) => ShiftWindow
}): PlanValidation {
  const errors: string[] = []
  const requiredMinutes = input.targets.reduce((s, t) => s + t.minutes, 0)
  if (input.targets.length === 0) errors.push('Chọn ít nhất một lượt trễ hoặc ngày cần bù.')
  if (input.sessions.length === 0) errors.push('Thêm ít nhất một buổi làm bù.')
  const earliest = input.targets.map((t) => t.date).sort()[0]
  const latestAllowed = earliest ? addDaysKey(earliest, input.withinDays) : null

  const sessionErrors = input.sessions.map((s, i) => {
    if (s.endMin <= s.startMin) return 'Giờ kết thúc phải sau giờ bắt đầu.'
    if (s.date < input.today) return 'Ngày làm bù không được ở quá khứ.'
    if (latestAllowed && s.date > latestAllowed) return `Ngày làm bù phải trong vòng ${input.withinDays} ngày kể từ ngày cần bù.`
    const shift = input.regularShiftOn(s.date)
    if (shift && s.startMin < shift.endMin && s.endMin > shift.startMin) return 'Khung giờ này trùng ca làm việc thường.'
    for (let j = 0; j < i; j++) {
      const o = input.sessions[j]!
      if (o.date === s.date && s.startMin < o.endMin && s.endMin > o.startMin) return 'Buổi này trùng giờ với buổi bù khác.'
    }
    return null
  })
  const plannedMinutes = input.sessions.reduce((s, x) => s + Math.max(0, x.endMin - x.startMin), 0)
  const shortfall = Math.max(0, requiredMinutes - plannedMinutes)
  if (shortfall > 0) errors.push(`Còn thiếu ${shortfall} phút.`)
  return { requiredMinutes, plannedMinutes, shortfall, sessionErrors, errors, ok: errors.length === 0 && sessionErrors.every((e) => e == null) }
}

const MIN = 60 * 1000

/** Đối chiếu một buổi làm bù với dữ liệu chấm công (Backend Schema 6.8). */
export function reconcileSession(session: { startAt: Date; endAt: Date }, punches: readonly Date[]): number {
  const s = session.startAt.getTime()
  const e = session.endAt.getTime()
  let inAt: number | null = null
  let outAt: number | null = null
  for (const p of punches) {
    const t = p.getTime()
    if (t >= s - 30 * MIN && t <= e && (inAt == null || t < inAt)) inAt = t
    if (t >= s && t <= e + 120 * MIN && (outAt == null || t > outAt)) outAt = t
  }
  if (inAt == null || outAt == null) return 0
  const actual = Math.floor((Math.min(outAt, e) - Math.max(inAt, s)) / MIN)
  return Math.max(0, actual)
}

/** Kết quả đăng ký khi mọi buổi đã đối chiếu: đủ → COMPLETED, thiếu → SHORTFALL; chưa đủ dữ liệu → null. */
export function requestOutcome(sessions: readonly { actualMinutes: number | null }[], requiredMinutes: number): 'COMPLETED' | 'SHORTFALL' | null {
  if (sessions.length === 0 || sessions.some((s) => s.actualMinutes == null)) return null
  const total = sessions.reduce((a, s) => a + (s.actualMinutes ?? 0), 0)
  return total >= requiredMinutes ? 'COMPLETED' : 'SHORTFALL'
}

export function sessionInstants(s: PlanSession): { startAt: Date; endAt: Date } {
  return { startAt: instantAt(s.date, s.startMin), endAt: instantAt(s.date, s.endMin) }
}
