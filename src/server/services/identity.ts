import { db, type Tx } from '@/server/db'
import { audit } from '@/server/audit'
import { BusinessError, ForbiddenError, NotFoundError, type Actor } from '@/server/actor'
import { decrypt, encrypt, hmac, last4, maskNumber } from '@/server/crypto'
import { fileMeta, assertOwnUpload } from '@/server/services/files'
import { diff, loadEmployeeAccess } from '@/server/services/employees'
import { dbDate } from '@/lib/time'
import type { DependentInput, IdentityUpsertInput } from '@/lib/schemas/employees'

/** Thông điệp trùng CCCD — không lộ hồ sơ của người kia (checklist Phase 5). */
export const CCCD_DUPLICATE = 'Số CCCD này đã được khai báo cho một hồ sơ khác. Vui lòng kiểm tra lại hoặc liên hệ phòng Nhân sự.'

export async function assertCccdFree(cccd: string, employeeId: string, tx: Tx = db) {
  const other = await tx.employeeIdentity.findUnique({ where: { cccdHash: hmac(cccd) }, select: { employeeId: true } })
  if (other && other.employeeId !== employeeId) throw new BusinessError(CCCD_DUPLICATE, { cccd: CCCD_DUPLICATE })
}

export const maskCccd = (l4: string | null | undefined) => maskNumber(l4, '0790', 4)
/** Che số định danh thân nhân: ****1234 */
export const maskId = (l4: string | null | undefined) => (l4 ? `****${l4}` : '—')

/** Tab Giấy tờ & địa chỉ + Thân nhân (số đã che). */
export async function getIdentityView(actor: Actor, employeeId: string) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.sensitive) throw new ForbiddenError()
  const [identity, dependents, pending] = await Promise.all([
    db.employeeIdentity.findUnique({ where: { employeeId } }),
    db.dependent.findMany({ where: { employeeId, deletedAt: null }, orderBy: [{ dob: 'asc' }] }),
    db.profileChangeRequest.findMany({ where: { employeeId, status: 'PENDING' }, select: { id: true, changeGroup: true, targetId: true, createdAt: true } }),
  ])
  const [front, back] = await Promise.all([fileMeta(actor, identity?.cccdFrontFileId), fileMeta(actor, identity?.cccdBackFileId)])
  return {
    access,
    identity: identity
      ? {
          cccdMasked: maskCccd(identity.cccdLast4),
          cccdIssueDate: identity.cccdIssueDate,
          cccdIssuePlace: identity.cccdIssuePlace,
          cccdExpiryDate: identity.cccdExpiryDate,
          front,
          back,
          hasFront: !!identity.cccdFrontFileId,
          hasBack: !!identity.cccdBackFileId,
          permanentAddressLine: identity.permanentAddressLine,
          permanentWard: identity.permanentWard,
          permanentProvince: identity.permanentProvince,
          currentAddressLine: identity.currentAddressLine,
          currentWard: identity.currentWard,
          currentProvince: identity.currentProvince,
        }
      : null,
    dependents: dependents.map((d) => ({
      id: d.id,
      fullName: d.fullName,
      relation: d.relation,
      dob: d.dob,
      gender: d.gender,
      idMasked: maskId(d.idNumberLast4),
      hasId: !!d.idNumberEnc,
      healthInsuranceNo: d.healthInsuranceNo,
      insuranceScheme: d.insuranceScheme,
      insuredFrom: d.insuredFrom,
      insuredTo: d.insuredTo,
      isInsured: d.isInsured,
    })),
    pending,
  }
}

/** Xem số đầy đủ: chính mình hoặc HR + PII_VIEW; luôn ghi audit pii.view. */
export async function revealNumber(actor: Actor, input: { kind: 'cccd' | 'dependent'; employeeId: string; dependentId?: string }, ip: string | null) {
  const { access } = await loadEmployeeAccess(actor, input.employeeId)
  if (!access.fullPii) throw new ForbiddenError('Bạn cần quyền xem dữ liệu nhạy cảm (PII_VIEW).')
  let value: string
  if (input.kind === 'cccd') {
    const idt = await db.employeeIdentity.findUnique({ where: { employeeId: input.employeeId }, select: { cccdEnc: true } })
    if (!idt) throw new NotFoundError()
    value = decrypt(idt.cccdEnc)
  } else {
    const d = await db.dependent.findFirst({ where: { id: input.dependentId, employeeId: input.employeeId }, select: { idNumberEnc: true } })
    if (!d?.idNumberEnc) throw new NotFoundError()
    value = decrypt(d.idNumberEnc)
  }
  await audit(actor, 'pii.view', { type: 'employee_pii', id: input.employeeId }, { ip, after: { field: input.kind, dependentId: input.dependentId ?? null } })
  return value
}

async function assertCccdFiles(actor: Actor, ids: (string | null | undefined)[]) {
  for (const id of ids) if (id) await assertOwnUpload(actor, id, 'cccd')
}

/** Ghi CCCD + địa chỉ thường trú (HR trực tiếp hoặc khi duyệt yêu cầu). */
export async function applyIdentity(
  tx: Tx,
  employeeId: string,
  input: Partial<Omit<IdentityUpsertInput, 'cccd'>> & { cccd?: string | null },
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> } | null> {
  const before = await tx.employeeIdentity.findUnique({ where: { employeeId } })
  const data: Record<string, unknown> = {}
  if (input.cccd) {
    await assertCccdFree(input.cccd, employeeId, tx)
    Object.assign(data, { cccdEnc: encrypt(input.cccd), cccdHash: hmac(input.cccd), cccdLast4: last4(input.cccd) })
  }
  if (input.cccdIssueDate !== undefined) data.cccdIssueDate = dbDate(input.cccdIssueDate)
  if (input.cccdIssuePlace !== undefined) data.cccdIssuePlace = input.cccdIssuePlace
  if (input.cccdExpiryDate !== undefined) data.cccdExpiryDate = input.cccdExpiryDate ? dbDate(input.cccdExpiryDate) : null
  if (input.cccdFrontFileId !== undefined && input.cccdFrontFileId) data.cccdFrontFileId = input.cccdFrontFileId
  if (input.cccdBackFileId !== undefined && input.cccdBackFileId) data.cccdBackFileId = input.cccdBackFileId
  for (const k of ['permanentAddressLine', 'permanentWard', 'permanentProvince'] as const) if (input[k] !== undefined) data[k] = input[k]

  const keys = ['cccdLast4', 'cccdIssueDate', 'cccdIssuePlace', 'cccdExpiryDate', 'cccdFrontFileId', 'cccdBackFileId', 'permanentAddressLine', 'permanentWard', 'permanentProvince']
  if (!before) {
    if (!data.cccdEnc) throw new BusinessError('Nhập số CCCD.', { cccd: 'Nhập số CCCD.' })
    for (const k of ['cccdIssueDate', 'cccdIssuePlace', 'permanentAddressLine', 'permanentWard', 'permanentProvince'])
      if (!data[k]) throw new BusinessError('Cần đủ CCCD (số, ngày cấp, nơi cấp) và địa chỉ thường trú.')
    await tx.employeeIdentity.create({ data: { employeeId, ...(data as object) } as never })
    const d = diff({}, data, keys)!
    delete d.after.cccdLast4
    return { before: {}, after: { ...d.after, cccd: true } }
  }
  const d = diff(before, data, keys)
  if (!d) return null
  await tx.employeeIdentity.update({ where: { employeeId }, data })
  // cccd → redact() ghi “(đã thay đổi)”; không lưu 4 số cuối vào lịch sử
  if ('cccdLast4' in d.after || input.cccd) {
    delete d.before.cccdLast4
    delete d.after.cccdLast4
    d.before.cccd = true
    d.after.cccd = true
  }
  return d
}

export async function upsertIdentity(actor: Actor, employeeId: string, input: IdentityUpsertInput) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.canEdit) throw new ForbiddenError()
  await assertCccdFiles(actor, [input.cccdFrontFileId, input.cccdBackFileId])
  await db.$transaction(async (tx) => {
    const d = await applyIdentity(tx, employeeId, { ...input, cccd: input.cccd || null })
    if (d) await audit(actor, 'identity.update', { type: 'employee', id: employeeId }, { ...d, tx })
  })
}

const DEP_KEYS = ['fullName', 'relation', 'dob', 'gender', 'idNumberLast4', 'healthInsuranceNo', 'insuranceScheme', 'insuredFrom', 'insuredTo', 'isInsured']

function depData(input: DependentInput) {
  return {
    fullName: input.fullName,
    relation: input.relation,
    dob: dbDate(input.dob),
    gender: input.gender ?? null,
    healthInsuranceNo: input.healthInsuranceNo ?? null,
    insuranceScheme: input.insuranceScheme ?? null,
    insuredFrom: input.insuredFrom ? dbDate(input.insuredFrom) : null,
    insuredTo: input.insuredTo ? dbDate(input.insuredTo) : null,
    isInsured: input.isInsured,
    ...(input.idNumber ? { idNumberEnc: encrypt(input.idNumber), idNumberLast4: last4(input.idNumber) } : {}),
  }
}

/** Thêm/sửa thân nhân trong giao dịch; trả về diff cho lịch sử. */
export async function applyDependent(tx: Tx, employeeId: string, id: string | null, input: DependentInput) {
  const data = depData(input)
  if (!id) {
    const created = await tx.dependent.create({ data: { employeeId, ...data }, select: { id: true } })
    const d = diff({}, data, DEP_KEYS)!
    delete d.after.idNumberLast4
    return { id: created.id, action: 'dependent.add', before: null, after: { ...d.after, ...(input.idNumber ? { idNumber: true } : {}) } }
  }
  const before = await tx.dependent.findFirst({ where: { id, employeeId, deletedAt: null } })
  if (!before) throw new NotFoundError('Không tìm thấy thân nhân.')
  await tx.dependent.update({ where: { id }, data })
  const d = diff(before, data, DEP_KEYS) ?? { before: {}, after: {} }
  if ('idNumberLast4' in d.after) {
    delete d.before.idNumberLast4
    delete d.after.idNumberLast4
    d.before.idNumber = true
    d.after.idNumber = true
  }
  return { id, action: 'dependent.update', before: { fullName: before.fullName, ...d.before }, after: { fullName: data.fullName, ...d.after } }
}

export async function removeDependentTx(tx: Tx, employeeId: string, id: string) {
  const before = await tx.dependent.findFirst({ where: { id, employeeId, deletedAt: null }, select: { fullName: true, relation: true } })
  if (!before) throw new NotFoundError('Không tìm thấy thân nhân.')
  await tx.dependent.update({ where: { id }, data: { deletedAt: new Date(), isInsured: false } })
  return { action: 'dependent.remove', before: { ...before }, after: null }
}

export async function upsertDependent(actor: Actor, employeeId: string, id: string | null, input: DependentInput) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.canEdit) throw new ForbiddenError()
  await db.$transaction(async (tx) => {
    const r = await applyDependent(tx, employeeId, id, input)
    await audit(actor, r.action, { type: 'employee', id: employeeId }, { before: r.before, after: r.after, tx })
  })
}

export async function removeDependent(actor: Actor, employeeId: string, id: string) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.canEdit) throw new ForbiddenError()
  await db.$transaction(async (tx) => {
    const r = await removeDependentTx(tx, employeeId, id)
    await audit(actor, r.action, { type: 'employee', id: employeeId }, { before: r.before, tx })
  })
}

/** Lấy số đầy đủ để điền sẵn form sửa thân nhân (chỉ khi được xem đầy đủ). */
export async function dependentForEdit(actor: Actor, employeeId: string, id: string) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.sensitive) throw new ForbiddenError()
  const d = await db.dependent.findFirst({ where: { id, employeeId, deletedAt: null } })
  if (!d) throw new NotFoundError()
  return d
}

/** Nơi ở hiện tại (form liên lạc) — null khi chưa khai báo CCCD. */
export async function getCurrentAddress(actor: Actor, employeeId: string) {
  const { access } = await loadEmployeeAccess(actor, employeeId)
  if (!access.sensitive) throw new ForbiddenError()
  return db.employeeIdentity.findUnique({ where: { employeeId }, select: { currentAddressLine: true, currentWard: true, currentProvince: true } })
}
