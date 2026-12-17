'use client'

import * as React from 'react'
import { MoreHorizontal, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input'
import { ROLE_LABEL, PERMISSION_LABEL } from '@/lib/constants'
import {
  createUserAction,
  grantPermissionAction,
  resendActivationAction,
  revokePermissionAction,
  setRolesAction,
  setUserActiveAction,
} from '@/server/actions/users'

type EmpOption = { id: string; code: string; fullName: string; emailWork: string; unit: string }
type Org = { id: string; name: string }
const EXTRA_ROLES = ['HR', 'LEADER', 'ADMIN'] as const
type ExtraRole = (typeof EXTRA_ROLES)[number]

export function CreateUserDialog({ employees, isAdmin }: { employees: EmpOption[]; isAdmin: boolean }) {
  const [open, setOpen] = React.useState(false)
  const [empId, setEmpId] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [name, setName] = React.useState('')
  const [roles, setRoles] = React.useState<ExtraRole[]>([])
  const [fe, setFe] = React.useState<Record<string, string>>({})
  const [pending, start] = React.useTransition()
  function pick(id: string) {
    setEmpId(id)
    const e = employees.find((x) => x.id === id)
    if (e) {
      setEmail(e.emailWork)
      setName(e.fullName)
    }
  }
  function submit() {
    start(async () => {
      const r = await createUserAction({ employeeId: empId || null, email, name, roles })
      if (r.ok) {
        toast.success('Đã tạo tài khoản và gửi mail kích hoạt.')
        setOpen(false)
        setEmpId('')
        setEmail('')
        setName('')
        setRoles([])
        setFe({})
      } else {
        setFe(r.fieldErrors ?? {})
        toast.error(r.error)
      }
    })
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus strokeWidth={1.75} /> Tạo tài khoản
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tạo tài khoản</DialogTitle>
            <DialogDescription>Hệ thống gửi mail kích hoạt (hiệu lực 7 ngày) để người dùng tự đặt mật khẩu.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Nhân viên" htmlFor="u-emp" required={!isAdmin} error={fe.employeeId} hint={isAdmin ? 'Để trống nếu là tài khoản quản trị không gắn hồ sơ.' : undefined}>
              <NativeSelect id="u-emp" value={empId} onChange={(e) => pick(e.target.value)}>
                <option value="">— Chọn nhân viên chưa có tài khoản —</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.code} · {e.fullName} · {e.unit}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Họ tên" htmlFor="u-name" required error={fe.name}>
              <Input id="u-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email đăng nhập" htmlFor="u-email" required error={fe.email}>
              <Input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {isAdmin ? (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Vai trò bổ sung</legend>
                <p className="text-xs text-muted-foreground">Nhân viên và Quản lý trực tiếp được xác định tự động từ hồ sơ và cây đơn vị.</p>
                {EXTRA_ROLES.map((r) => (
                  <label key={r} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={roles.includes(r)} onChange={(e) => setRoles((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r)))} />
                    {ROLE_LABEL[r]}
                  </label>
                ))}
              </fieldset>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button onClick={submit} loading={pending}>
              Tạo và gửi kích hoạt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export type UserRow = {
  id: string
  name: string
  email: string
  roles: string[]
  permissions: { id: string; permission: string; organization: string | null; reason: string }[]
  isActive: boolean
  activated: boolean
}

export function UserRowActions({ user, isAdmin, orgs, isSelf }: { user: UserRow; isAdmin: boolean; orgs: Org[]; isSelf: boolean }) {
  const [dialog, setDialog] = React.useState<null | 'roles' | 'grant' | 'lock'>(null)
  const [pending, start] = React.useTransition()
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn()
      if (r.ok) toast.success(msg)
      else toast.error(r.error)
    })
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Thao tác với ${user.name}`} disabled={pending}>
            <MoreHorizontal strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {!user.activated ? <DropdownMenuItem onSelect={() => run(() => resendActivationAction(user.id), 'Đã gửi lại mail kích hoạt.')}>Gửi lại kích hoạt</DropdownMenuItem> : null}
          {isAdmin ? (
            <>
              <DropdownMenuItem onSelect={() => setDialog('roles')}>Đổi vai trò</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog('grant')}>Cấp quyền bổ sung</DropdownMenuItem>
              {user.permissions.length ? <DropdownMenuSeparator /> : null}
              {user.permissions.map((p) => (
                <DropdownMenuItem key={p.id} onSelect={() => run(() => revokePermissionAction(p.id), 'Đã thu hồi quyền.')}>
                  Thu hồi: {PERMISSION_LABEL[p.permission as keyof typeof PERMISSION_LABEL]}
                  {p.organization ? ` (${p.organization})` : ''}
                </DropdownMenuItem>
              ))}
              {!isSelf ? (
                <>
                  <DropdownMenuSeparator />
                  {user.isActive ? (
                    <DropdownMenuItem className="text-destructive" onSelect={() => setDialog('lock')}>
                      Khóa tài khoản
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => run(() => setUserActiveAction({ userId: user.id, active: true }), 'Đã mở khóa tài khoản.')}>Mở khóa tài khoản</DropdownMenuItem>
                  )}
                </>
              ) : null}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === 'roles' ? <RolesDialog user={user} onClose={() => setDialog(null)} /> : null}
      {dialog === 'grant' ? <GrantDialog user={user} orgs={orgs} onClose={() => setDialog(null)} /> : null}
      <Dialog open={dialog === 'lock'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Khóa tài khoản {user.email}?</DialogTitle>
            <DialogDescription>Người dùng bị đăng xuất khỏi mọi thiết bị và không đăng nhập được cho đến khi mở khóa.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() => {
                run(() => setUserActiveAction({ userId: user.id, active: false }), 'Đã khóa tài khoản.')
                setDialog(null)
              }}
            >
              Khóa tài khoản
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function RolesDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [roles, setRoles] = React.useState<ExtraRole[]>(user.roles.filter((r): r is ExtraRole => (EXTRA_ROLES as readonly string[]).includes(r)))
  const [pending, start] = React.useTransition()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Vai trò của {user.name}</DialogTitle>
          <DialogDescription>Thay đổi vai trò được ghi vào nhật ký kiểm toán.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {EXTRA_ROLES.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm">
              <Checkbox checked={roles.includes(r)} onChange={(e) => setRoles((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r)))} />
              {ROLE_LABEL[r]}
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            loading={pending}
            onClick={() =>
              start(async () => {
                const r = await setRolesAction({ userId: user.id, roles })
                if (r.ok) {
                  toast.success('Đã lưu vai trò.')
                  onClose()
                } else toast.error(r.error)
              })
            }
          >
            Lưu vai trò
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function GrantDialog({ user, orgs, onClose }: { user: UserRow; orgs: Org[]; onClose: () => void }) {
  const [permission, setPermission] = React.useState<'PII_VIEW' | 'PARTY_VIEW' | 'UNION_OFFICER'>('PII_VIEW')
  const [organizationId, setOrg] = React.useState('')
  const [reason, setReason] = React.useState('')
  const [fe, setFe] = React.useState<Record<string, string>>({})
  const [pending, start] = React.useTransition()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cấp quyền bổ sung cho {user.name}</DialogTitle>
          <DialogDescription>Quyền xem dữ liệu nhạy cảm phải có lý do và được ghi nhật ký.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Quyền" htmlFor="g-perm" required>
            <NativeSelect id="g-perm" value={permission} onChange={(e) => setPermission(e.target.value as typeof permission)}>
              {Object.entries(PERMISSION_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {permission === 'UNION_OFFICER' ? (
            <Field label="Tổ chức phụ trách" htmlFor="g-org" required error={fe.organizationId}>
              <NativeSelect id="g-org" value={organizationId} onChange={(e) => setOrg(e.target.value)}>
                <option value="">— Chọn tổ chức —</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          <Field label="Lý do" htmlFor="g-reason" required error={fe.reason}>
            <Textarea id="g-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Phụ trách hồ sơ nhân sự theo Quyết định 12/QĐ-TCLĐ" />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            loading={pending}
            onClick={() =>
              start(async () => {
                const r = await grantPermissionAction({ userId: user.id, permission, organizationId: organizationId || null, reason })
                if (r.ok) {
                  toast.success('Đã cấp quyền.')
                  onClose()
                } else {
                  setFe(r.fieldErrors ?? {})
                  toast.error(r.error)
                }
              })
            }
          >
            Cấp quyền
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
