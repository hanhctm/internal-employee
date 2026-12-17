/**
 * Backend Schema 4.3 — người duyệt trực tiếp của một nhân viên.
 * chain: đơn vị của nhân viên rồi lần lượt các đơn vị cha đến gốc.
 */
export type UnitLink = { id: string; managerEmployeeId: string | null }

export function pickApprover(employeeId: string, chain: UnitLink[], topApproverEmployeeId: string | null): string | null {
  for (const unit of chain) {
    if (unit.managerEmployeeId && unit.managerEmployeeId !== employeeId) return unit.managerEmployeeId
  }
  if (topApproverEmployeeId && topApproverEmployeeId !== employeeId) return topApproverEmployeeId
  return null
}

/** Danh sách id đơn vị từ path '/a/b/c/' theo thứ tự từ đơn vị hiện tại lên gốc. */
export function unitIdsUpward(path: string): string[] {
  return path.split('/').filter(Boolean).reverse()
}
