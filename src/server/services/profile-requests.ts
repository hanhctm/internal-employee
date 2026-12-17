import { db } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, assertRole, hasPermission, hasRole, type Actor } from '@/server/actor'
import { decryptJson, encryptJson } from '@/server/crypto'
import { enqueueEmail } from '@/server/email/outbox'
import { appUrl } from '@/server/email/transport'
import { notify, usersWithRole } from '@/server/notify'
import { assertOwnUpload, fileMeta } from '@/server/services/files'
import { applyDependent, applyIdentity, assertCccdFree, maskCccd, maskId, removeDependentTx } from '@/server/services/identity'
import { CHANGE_GROUP_LABEL, GENDER_LABEL } from '@/lib/constants'
import { dateKeyOfDbDate, fmtDateKey } from '@/lib/time'
import type { ProfileChangeInput } from '@/lib/schemas/employees'

type Group = keyof typeof CHANGE_GROUP_LABEL

/** Tạo đề nghị thay đổi (FR-1.2): payload mã hóa, khóa nhóm đó đến khi có kết quả. */
export async function requestProfileChange(actor: Actor, input: ProfileChangeInput) {
  const employeeId = actor.employeeId
  if (!employeeId) throw new ForbiddenError('Tài khoản chưa gắn hồ sơ nhân viên.')
  const targetId = 'targetId' in input ? input.targetId : null
  if (targetId) {
    const dep = await db.dependent.findFirst({ where: { id: targetId, employeeId, deletedAt: null }, select: { id: true } })
    if (!dep) throw new NotFoundError('Không tìm thấy thân nhân.')
  }
  if (input.group === 'IDENTITY') {
    await assertCccdFree(input.data.cccd, employeeId)
    const d = input.data
    if (!(await db.employeeIdentity.count({ where: { employeeId } })) && !(d.permanentAddressLine && d.permanentWard && d.permanentProvince))
      throw new BusinessError('Lần khai báo đầu cần nhập cả địa chỉ thường trú.', { permanentAddressLine: 'Nhập địa chỉ thường trú.' })
  }
  if (input.group === 'PERMANENT_ADDRESS' && !(await db.employeeIdentity.count({ where: { employeeId } })))
    throw new BusinessError('Bạn cần khai báo CCCD trước; địa chỉ thường trú gửi kèm trong đề nghị CCCD.')
  for (const f of input.evidenceFileIds) await assertOwnUpload(actor, f, input.group === 'IDENTITY' ? 'cccd' : 'evidence')
  const pending = await db.profileChangeRequest.count({ where: { employeeId, changeGroup: input.group, targetId, status: 'PENDING' } })
  if (pending) throw new BusinessError('Bạn đã có đề nghị đang chờ duyệt cho mục này.')
  const req = await db.profileChangeRequest.create({
    data: { employeeId, changeGroup: input.group, targetId, payloadEnc: encryptJson(input.data), evidenceFileIds: input.evidenceFileIds },
    select: { id: true },
  })
  await audit(actor, 'profile_change.request', { type: 'employee', id: employeeId }, { after: { group: input.group, requestId: req.id } })
  const hr = await usersWithRole('HR')
  await notify(
    hr.filter((u) => u.employeeId !== employeeId).map((u) => u.id),
    { type: 'profile_change', title: `${actor.name} đề nghị thay đổi ${CHANGE_GROUP_LABEL[input.group].toLowerCase()}`, link: `/profile-requests?id=${req.id}` },
  )
  return req.id
}

export async function cancelProfileChange(actor: Actor, id: string) {
  const n = await db.profileChangeRequest.updateMany({ where: { id, employeeId: actor.employeeId ?? '-', status: 'PENDING' }, data: { status: 'CANCELLED' } })
  if (!n.count) throw new BusinessError('Đề nghị không còn ở trạng thái chờ duyệt.')
  await audit(actor, 'profile_change.cancel', { type: 'employee', id: actor.employeeId! }, { after: { requestId: id } })
}

export async function listProfileRequests(actor: Actor, f: { status?: string; page?: number }) {
  assertRole(actor, 'HR')
  const status = (['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(f.status ?? '') ? f.status : 'PENDING') as 'PENDING'
  const where = { status }
  const page = Math.max(1, f.page ?? 1)
  const [total, rows] = await Promise.all([
    db.profileChangeRequest.count({ where }),
    db.profileChangeRequest.findMany({
      where,
      orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      skip: (page - 1) * 20,
      take: 20,
      select: {
        id: true,
        changeGroup: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
        evidenceFileIds: true,
        employee: { select: { id: true, code: true, fullName: true, orgUnit: { select: { name: true } } } },
      },
    }),
  ])
  return { total, page, pageSize: 20, status, rows }
}

export async function countPendingProfileRequests() {
  return db.profileChangeRequest.count({ where: { status: 'PENDING' } })
}

type Row = { label: string; old: string; new: string; changed: boolean }

const d = (v: string | Date | null | undefined) => (v ? fmtDateKey(v instanceof Date ? dateKeyOfDbDate(v) : v) : '—')
const t = (v: string | null | undefined) => (v && v.trim() ? v : '—')

/** Bảng so sánh Cũ / Mới (App Flow 6 — drawer duyệt). Số CCCD che trừ khi có PII_VIEW. */
export async function getProfileRequest(actor: Actor, id: string) {
  const req = await db.profileChangeRequest.findUnique({
    where: { id },
    include: { employee: { select: { id: true, code: true, fullName: true, gender: true, orgUnit: { select: { name: true } } } } },
  })
  if (!req) throw new NotFoundError()
  const own = req.employeeId === actor.employeeId
  if (!own && !hasRole(actor, 'HR')) throw new ForbiddenError()
  const full = own || hasPermission(actor, 'PII_VIEW')
  const payload = decryptJson<Record<string, unknown>>(req.payloadEnc)
  const group = req.changeGroup as Group
  const rows: Row[] = []
  const push = (label: string, oldV: string, newV: string) => rows.push({ label, old: oldV, new: newV, changed: oldV !== newV })

  if (group === 'IDENTITY' || group === 'PERMANENT_ADDRESS') {
    const cur = await db.employeeIdentity.findUnique({ where: { employeeId: req.employeeId } })
    if (group === 'IDENTITY') {
      const p = payload as { cccd: string; cccdIssueDate: string; cccdIssuePlace: string; cccdExpiryDate?: string | null }
      const newMasked = full ? p.cccd : maskCccd(p.cccd.slice(-4))
      const oldMasked = cur ? maskCccd(cur.cccdLast4) : '—'
      rows.push({ label: 'Số CCCD', old: oldMasked, new: newMasked, changed: !cur || cur.cccdLast4 !== p.cccd.slice(-4) || full })
      push('Ngày cấp', d(cur?.cccdIssueDate), d(p.cccdIssueDate))
      push('Nơi cấp', t(cur?.cccdIssuePlace), t(p.cccdIssuePlace))
      push('Ngày hết hạn', d(cur?.cccdExpiryDate), d(p.cccdExpiryDate))
      const a = payload as { permanentAddressLine?: string; permanentWard?: string; permanentProvince?: string }
      if (a.permanentAddressLine) {
        push('Thường trú: số nhà, đường', t(cur?.permanentAddressLine), t(a.permanentAddressLine))
        push('Thường trú: phường/xã', t(cur?.permanentWard), t(a.permanentWard))
        push('Thường trú: tỉnh/thành', t(cur?.permanentProvince), t(a.permanentProvince))
      }
    } else {
      const p = payload as { permanentAddressLine: string; permanentWard: string; permanentProvince: string }
      push('Số nhà, đường', t(cur?.permanentAddressLine), t(p.permanentAddressLine))
      push('Phường/xã', t(cur?.permanentWard), t(p.permanentWard))
      push('Tỉnh/thành', t(cur?.permanentProvince), t(p.permanentProvince))
    }
  } else {
    const cur = req.targetId ? await db.dependent.findUnique({ where: { id: req.targetId } }) : null
    if (group === 'DEPENDENT_REMOVE') {
      push('Thân nhân', cur ? `${cur.fullName} (${cur.relation})` : '—', 'Ngưng theo dõi')
      push('Lý do', '—', t(String(payload.reason ?? '')))
    } else {
      const p = payload as { fullName: string; relation: string; dob: string; gender?: 'MALE' | 'FEMALE' | null; idNumber?: string | null; healthInsuranceNo?: string | null; insuranceScheme?: string | null; insuredFrom?: string | null; insuredTo?: string | null; isInsured: boolean }
      push('Họ tên', t(cur?.fullName), p.fullName)
      push('Quan hệ', t(cur?.relation), p.relation)
      push('Ngày sinh', d(cur?.dob), d(p.dob))
      push('Giới tính', cur?.gender ? GENDER_LABEL[cur.gender] : '—', p.gender ? GENDER_LABEL[p.gender] : '—')
      const newId = p.idNumber ? (full ? p.idNumber : maskId(p.idNumber.slice(-4))) : cur?.idNumberLast4 ? maskId(cur.idNumberLast4) : '—'
      push('Số CCCD/định danh', cur?.idNumberLast4 ? maskId(cur.idNumberLast4) : '—', newId)
      push('Mã BHYT', t(cur?.healthInsuranceNo), t(p.healthInsuranceNo))
      push('Hình thức tham gia', t(cur?.insuranceScheme), t(p.insuranceScheme))
      push('Đóng BHYT từ', d(cur?.insuredFrom), d(p.insuredFrom))
      push('Đến', d(cur?.insuredTo), d(p.insuredTo))
      push('Đang đóng BHYT', cur ? (cur.isInsured ? 'Có' : 'Không') : '—', p.isInsured ? 'Có' : 'Không')
    }
  }
  const evidence = (await Promise.all(req.evidenceFileIds.map((f) => fileMeta(actor, f)))).filter((x) => x !== null)
  const reviewer = req.reviewedBy ? await db.user.findUnique({ where: { id: req.reviewedBy }, select: { name: true } }) : null
  return {
    id: req.id,
    group,
    status: req.status,
    createdAt: req.createdAt,
    reviewedAt: req.reviewedAt,
    reviewNote: req.reviewNote,
    reviewerName: reviewer?.name ?? null,
    employee: req.employee,
    rows,
    evidence,
    hiddenEvidence: req.evidenceFileIds.length - evidence.length,
    canReview: req.status === 'PENDING' && hasRole(actor, 'HR') && !own,
  }
}

/** Duyệt/từ chối: chống duyệt trùng bằng UPDATE … WHERE status='PENDING'; áp payload trong cùng giao dịch. */
export async function reviewProfileChange(actor: Actor, input: { id: string; decision: 'APPROVE' | 'REJECT'; note?: string | null }) {
  assertRole(actor, 'HR')
  const req = await db.profileChangeRequest.findUnique({ where: { id: input.id }, include: { employee: { select: { fullName: true } } } })
  if (!req) throw new NotFoundError()
  if (req.employeeId === actor.employeeId) throw new ForbiddenError('Không thể tự duyệt thay đổi hồ sơ của chính mình.')
  const group = req.changeGroup as Group
  await db.$transaction(async (tx) => {
    const n = await tx.profileChangeRequest.updateMany({
      where: { id: req.id, status: 'PENDING' },
      data: { status: input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', reviewedBy: actor.userId, reviewedAt: new Date(), reviewNote: input.note ?? null },
    })
    if (!n.count) throw new BusinessError('Đề nghị đã được xử lý bởi người khác.')
    if (input.decision === 'REJECT') {
      await audit(actor, 'profile_change.reject', { type: 'employee', id: req.employeeId }, { after: { group, requestId: req.id, note: input.note }, tx })
      return
    }
    const payload = decryptJson<Record<string, unknown>>(req.payloadEnc)
    let change: { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null } | null = null
    if (group === 'IDENTITY') {
      const p = payload as { cccd: string; cccdIssueDate: string; cccdIssuePlace: string; cccdExpiryDate?: string | null; permanentAddressLine?: string; permanentWard?: string; permanentProvince?: string }
      const files = req.evidenceFileIds
      const r = await applyIdentity(tx, req.employeeId, {
        cccd: p.cccd,
        cccdIssueDate: p.cccdIssueDate,
        cccdIssuePlace: p.cccdIssuePlace,
        cccdExpiryDate: p.cccdExpiryDate ?? null,
        // Minh chứng CCCD: file 1 = mặt trước, file 2 = mặt sau
        cccdFrontFileId: files[0] ?? undefined,
        cccdBackFileId: files[1] ?? undefined,
        ...(p.permanentAddressLine ? { permanentAddressLine: p.permanentAddressLine, permanentWard: p.permanentWard, permanentProvince: p.permanentProvince as never } : {}),
      })
      change = r && { action: 'identity.update', ...r }
    } else if (group === 'PERMANENT_ADDRESS') {
      const r = await applyIdentity(tx, req.employeeId, payload as never)
      change = r && { action: 'identity.update', ...r }
    } else if (group === 'DEPENDENT_ADD' || group === 'DEPENDENT_UPDATE') {
      change = await applyDependent(tx, req.employeeId, group === 'DEPENDENT_ADD' ? null : req.targetId, payload as never)
    } else if (group === 'DEPENDENT_REMOVE' && req.targetId) {
      change = await removeDependentTx(tx, req.employeeId, req.targetId)
    }
    await audit(actor, 'profile_change.approve', { type: 'employee', id: req.employeeId }, { before: change?.before ?? null, after: { ...(change?.after ?? {}), group, requestId: req.id }, tx })
  })

  // Thông báo + mail kết quả
  const user = await db.user.findUnique({ where: { employeeId: req.employeeId }, select: { id: true, email: true, isActive: true } })
  if (user?.isActive) {
    const approved = input.decision === 'APPROVE'
    const nhom = CHANGE_GROUP_LABEL[group]
    await notify([user.id], {
      type: 'profile_change',
      title: `Đề nghị thay đổi ${nhom.toLowerCase()} ${approved ? 'đã được duyệt' : 'bị từ chối'}`,
      body: input.note ?? null,
      link: '/me/profile?tab=' + (group.startsWith('DEPENDENT') ? 'dependents' : 'identity'),
    })
    await enqueueEmail({
      template: 'profile-change-decision',
      to: user.email,
      dedupeKey: `profile-change-decision:${req.id}`,
      data: {
        ho_ten: req.employee.fullName,
        nhom: nhom.toLowerCase(),
        ket_qua: approved ? 'duyệt' : 'từ chối',
        ghi_chu: input.note ? `Ghi chú của phòng Nhân sự: ${input.note}` : '',
        link: appUrl('/me/profile'),
      },
    })
  }
}
