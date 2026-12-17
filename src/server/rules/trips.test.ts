import { describe, expect, it } from 'vitest'
import { memberWarnings, statusByDate } from './trips'

describe('trips', () => {
  it('hộ chiếu còn 5 tháng → cảnh báo', () => {
    const w = memberWarnings({ passportExpiresOn: '2027-08-01', departOn: '2027-03-01', returnOn: '2027-03-05', minValidityMonths: 6, otherTrips: [] })
    expect(w.map((x) => x.code)).toEqual(['PASSPORT_EXPIRING'])
  })
  it('trùng lịch', () => {
    const w = memberWarnings({ passportExpiresOn: '2030-01-01', departOn: '2027-03-01', returnOn: '2027-03-05', minValidityMonths: 6, otherTrips: [{ departOn: '2027-03-05', returnOn: '2027-03-09', decisionNo: '12/QĐ' }] })
    expect(w[0]?.code).toBe('OVERLAP')
  })
  it('trạng thái theo ngày', () => {
    const t = { status: 'PLANNED' as const, departOn: '2027-03-01', returnOn: '2027-03-05', actualReturnOn: null }
    expect(statusByDate(t, '2027-02-28')).toBe('PLANNED')
    expect(statusByDate(t, '2027-03-01')).toBe('ONGOING')
    expect(statusByDate(t, '2027-03-06')).toBe('RETURNED')
  })
})
