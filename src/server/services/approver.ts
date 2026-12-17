import { db, type Tx } from '@/server/db'
import { pickApprover, unitIdsUpward } from '@/server/rules/approver'
import { getRulesAt } from './rules'

/** Người duyệt trực tiếp hiện tại của nhân viên (chụp lại vào bản ghi lúc tạo). */
export async function resolveApprover(employeeId: string, tx: Tx = db): Promise<string | null> {
  const emp = await tx.employee.findUnique({ where: { id: employeeId }, select: { orgUnit: { select: { path: true } } } })
  if (!emp) return null
  const ids = unitIdsUpward(emp.orgUnit.path)
  const units = await tx.orgUnit.findMany({ where: { id: { in: ids } }, select: { id: true, managerEmployeeId: true } })
  const byId = new Map(units.map((u) => [u.id, u]))
  const chain = ids.map((id) => byId.get(id)).filter((u): u is NonNullable<typeof u> => Boolean(u))
  const rules = await getRulesAt()
  return pickApprover(employeeId, chain, rules.topApproverEmployeeId ?? null)
}
