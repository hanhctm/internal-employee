import { describe, expect, it } from 'vitest'
import { pickApprover, unitIdsUpward } from './approver'

const root = { id: 'root', managerEmployeeId: 'director' }
const dept = { id: 'dept', managerEmployeeId: 'head' }
const team = { id: 'team', managerEmployeeId: null }

describe('resolveApprover', () => {
  it('nhân viên thường → trưởng đơn vị', () => {
    expect(pickApprover('emp', [dept, root], 'director')).toBe('head')
  })
  it('trưởng đơn vị → quản lý đơn vị cha', () => {
    expect(pickApprover('head', [dept, root], 'director')).toBe('director')
  })
  it('đơn vị chưa có quản lý → đi ngược lên cha', () => {
    expect(pickApprover('emp', [team, dept, root], 'director')).toBe('head')
  })
  it('gốc cây (giám đốc) → topApprover nếu khác chính mình, ngược lại null', () => {
    expect(pickApprover('director', [root], 'director')).toBeNull()
    expect(pickApprover('director', [root], 'chairman')).toBe('chairman')
  })
  it('không có quản lý nào → topApprover', () => {
    expect(pickApprover('emp', [team, { id: 'r', managerEmployeeId: null }], 'director')).toBe('director')
  })
  it('đọc path đơn vị từ dưới lên', () => {
    expect(unitIdsUpward('/root/dept/team/')).toEqual(['team', 'dept', 'root'])
  })
})
