import { addDaysKey, addMonthsKey, type DateKey } from '@/lib/time'

export type TripStatus = 'PLANNED' | 'ONGOING' | 'RETURNED' | 'REPORTED' | 'CANCELLED'

export type MemberWarning = { code: 'NO_PASSPORT' | 'PASSPORT_EXPIRING' | 'OVERLAP' | 'PARTY_MEMBER'; message: string }

/** Cảnh báo khi thêm người đi (PRD FR-3.4, FR-3.8). */
export function memberWarnings(input: {
  passportExpiresOn: DateKey | null
  returnOn: DateKey
  departOn: DateKey
  minValidityMonths: number
  otherTrips: readonly { departOn: DateKey; returnOn: DateKey; decisionNo: string }[]
  isPartyMember?: boolean
}): MemberWarning[] {
  const w: MemberWarning[] = []
  if (!input.passportExpiresOn) w.push({ code: 'NO_PASSPORT', message: 'Chưa có hộ chiếu còn hiệu lực.' })
  else if (input.passportExpiresOn < addMonthsKey(input.returnOn, input.minValidityMonths))
    w.push({ code: 'PASSPORT_EXPIRING', message: `Hộ chiếu còn dưới ${input.minValidityMonths} tháng hiệu lực tính từ ngày về.` })
  for (const t of input.otherTrips) {
    if (t.departOn <= input.returnOn && t.returnOn >= input.departOn) w.push({ code: 'OVERLAP', message: `Trùng lịch với chuyến ${t.decisionNo}.` })
  }
  if (input.isPartyMember) w.push({ code: 'PARTY_MEMBER', message: 'Là Đảng viên — kiểm tra thủ tục với cấp ủy.' })
  return w
}

/** Trạng thái tự chuyển theo ngày (PRD FR-3.3). */
export function statusByDate(t: { status: TripStatus; departOn: DateKey; returnOn: DateKey; actualReturnOn: DateKey | null }, today: DateKey): TripStatus {
  if (t.status === 'CANCELLED' || t.status === 'REPORTED') return t.status
  const back = t.actualReturnOn ?? t.returnOn
  if (today > back) return 'RETURNED'
  if (today >= t.departOn) return 'ONGOING'
  return 'PLANNED'
}

export function reportDueOn(t: { returnOn: DateKey; actualReturnOn: DateKey | null }, reportDueDays: number): DateKey {
  return addDaysKey(t.actualReturnOn ?? t.returnOn, reportDueDays)
}

export function tripDaysForMember(t: { departOn: DateKey; returnOn: DateKey; actualReturnOn: DateKey | null }): { from: DateKey; to: DateKey } {
  return { from: t.departOn, to: t.actualReturnOn ?? t.returnOn }
}
