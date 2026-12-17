import type { DateKey } from '@/lib/time'

export type ShiftAssignmentLite = {
  shiftId: string
  orgUnitId: string | null
  employeeId: string | null
  effectiveFrom: DateKey
  effectiveTo: DateKey | null
}

/**
 * Ca áp dụng cho nhân viên vào ngày `date` (Backend Schema 2.8):
 * gán cá nhân > gán đơn vị gần nhất theo cây > ca mặc định (rule_sets.defaultShiftId).
 * `unitPaths` là map orgUnitId → materialized path; `employeeUnitPath` là path đơn vị của nhân viên.
 */
export function resolveShift(input: {
  employeeId: string
  employeeUnitPath: string
  date: DateKey
  assignments: readonly ShiftAssignmentLite[]
  unitPaths: ReadonlyMap<string, string>
  defaultShiftId: string
}): string {
  const active = input.assignments.filter((a) => a.effectiveFrom <= input.date && (a.effectiveTo == null || a.effectiveTo >= input.date))
  const personal = active
    .filter((a) => a.employeeId === input.employeeId)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0]
  if (personal) return personal.shiftId
  let best: { shiftId: string; depth: number; from: DateKey } | null = null
  for (const a of active) {
    if (!a.orgUnitId) continue
    const p = input.unitPaths.get(a.orgUnitId)
    if (!p || !input.employeeUnitPath.startsWith(p)) continue
    const depth = p.length
    if (!best || depth > best.depth || (depth === best.depth && a.effectiveFrom > best.from)) best = { shiftId: a.shiftId, depth, from: a.effectiveFrom }
  }
  return best?.shiftId ?? input.defaultShiftId
}
