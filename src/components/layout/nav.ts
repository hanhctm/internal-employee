import {
  AlertTriangle, Award, BarChart3, Building2, CalendarCheck, CalendarDays, CalendarOff, Clock, FileSpreadsheet, Globe2, HeartHandshake,
  Inbox, KeyRound, LayoutDashboard, ListChecks, Mail, MailCheck, Plane, ScrollText, SlidersHorizontal, Star, Timer, TimerReset, UserRound, Users, type LucideIcon,
} from 'lucide-react'

export type Role = 'EMPLOYEE' | 'MANAGER' | 'HR' | 'LEADER' | 'ADMIN'
export type NavGroup = 'top' | 'personal' | 'manage' | 'admin'
export type NavItem = { key: string; label: string; href: string; icon: LucideIcon; group: NavGroup; roles: Role[] | 'ALL'; unionOfficer?: boolean; count?: 'inbox' }

/** App Flow 2.1 — sidebar theo vai trò. */
export const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Tổng quan', href: '/dashboard', icon: LayoutDashboard, group: 'top', roles: 'ALL' },
  { key: 'me-profile', label: 'Hồ sơ của tôi', href: '/me/profile', icon: UserRound, group: 'personal', roles: ['EMPLOYEE'] },
  { key: 'me-attendance', label: 'Chấm công của tôi', href: '/me/attendance', icon: CalendarCheck, group: 'personal', roles: ['EMPLOYEE'] },
  { key: 'me-makeup', label: 'Công bù', href: '/me/makeup', icon: TimerReset, group: 'personal', roles: ['EMPLOYEE'] },
  { key: 'me-trips', label: 'Công tác của tôi', href: '/me/trips', icon: Plane, group: 'personal', roles: ['EMPLOYEE'] },
  { key: 'inbox', label: 'Cần xử lý', href: '/inbox', icon: Inbox, group: 'manage', roles: ['MANAGER', 'HR', 'LEADER'], count: 'inbox' },
  { key: 'employees', label: 'Nhân viên', href: '/employees', icon: Users, group: 'manage', roles: ['MANAGER', 'HR', 'LEADER'] },
  { key: 'team-attendance', label: 'Chấm công đơn vị', href: '/team/attendance', icon: CalendarDays, group: 'manage', roles: ['MANAGER', 'HR', 'LEADER'] },
  { key: 'team-warnings', label: 'Cảnh báo đi trễ', href: '/team/warnings', icon: AlertTriangle, group: 'manage', roles: ['MANAGER', 'HR', 'LEADER'] },
  { key: 'ratings', label: 'Xếp loại tháng', href: '/ratings', icon: Star, group: 'manage', roles: ['MANAGER', 'HR', 'LEADER'] },
  { key: 'att-imports', label: 'Nhập chấm công', href: '/attendance/imports', icon: FileSpreadsheet, group: 'manage', roles: ['HR'] },
  { key: 'att-late', label: 'Lượt đi trễ', href: '/attendance/late', icon: Timer, group: 'manage', roles: ['HR'] },
  { key: 'att-leaves', label: 'Nghỉ có phép', href: '/attendance/leaves', icon: CalendarOff, group: 'manage', roles: ['HR'] },
  { key: 'unions', label: 'Đoàn thể', href: '/unions', icon: HeartHandshake, group: 'manage', roles: ['HR', 'LEADER'], unionOfficer: true },
  { key: 'trips', label: 'Công tác nước ngoài', href: '/trips', icon: Globe2, group: 'manage', roles: ['HR', 'LEADER'] },
  { key: 'awards', label: 'Thi đua khen thưởng', href: '/awards', icon: Award, group: 'manage', roles: ['HR', 'LEADER'] },
  { key: 'reports', label: 'Báo cáo', href: '/reports', icon: BarChart3, group: 'manage', roles: ['HR', 'LEADER'] },
  { key: 'org-units', label: 'Đơn vị', href: '/admin/org-units', icon: Building2, group: 'admin', roles: ['ADMIN'] },
  { key: 'users', label: 'Tài khoản', href: '/admin/users', icon: KeyRound, group: 'admin', roles: ['ADMIN'] },
  { key: 'shifts', label: 'Ca làm việc', href: '/admin/shifts', icon: Clock, group: 'admin', roles: ['ADMIN'] },
  { key: 'holidays', label: 'Ngày lễ', href: '/admin/holidays', icon: CalendarDays, group: 'admin', roles: ['ADMIN', 'HR'] },
  { key: 'rules', label: 'Quy tắc', href: '/admin/rules', icon: SlidersHorizontal, group: 'admin', roles: ['ADMIN'] },
  { key: 'catalogs', label: 'Danh mục', href: '/admin/catalogs', icon: ListChecks, group: 'admin', roles: ['ADMIN'] },
  { key: 'email-templates', label: 'Mẫu email', href: '/admin/email-templates', icon: Mail, group: 'admin', roles: ['ADMIN'] },
  { key: 'email-outbox', label: 'Nhật ký mail', href: '/admin/email-outbox', icon: MailCheck, group: 'admin', roles: ['ADMIN'] },
  { key: 'audit-log', label: 'Nhật ký', href: '/admin/audit-log', icon: ScrollText, group: 'admin', roles: ['ADMIN', 'HR'] },
]

export const GROUP_LABEL: Record<NavGroup, string | null> = { top: null, personal: 'Cá nhân', manage: 'Quản lý', admin: 'Quản trị' }

export function visibleNavKeys(roles: Role[], isUnionOfficer: boolean): string[] {
  return NAV.filter((n) => n.roles === 'ALL' || n.roles.some((r) => roles.includes(r)) || (n.unionOfficer && isUnionOfficer)).map((n) => n.key)
}
