'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { dateKey, uuid } from '@/lib/schemas'
import {
  assignCodeSchema,
  attendanceImportSchema,
  attendancePreviewSchema,
  explanationSchema,
  holidaySchema,
  lateReviewSchema,
  leaveSchema,
  reassignSchema,
  shiftAssignmentSchema,
  shiftSchema,
} from '@/lib/schemas/attendance'
import * as late from '@/server/services/late'
import * as att from '@/server/services/attendance'
import * as imp from '@/server/services/attendance-import'
import * as li from '@/server/services/leave-import'
import { runAction } from './_run'

// ───── Giải trình ─────
export async function submitExplanationAction(input: unknown) {
  return runAction(explanationSchema, input, async (actor, d) => {
    const r = await late.submitExplanation(actor, d)
    revalidatePath(`/me/late/${d.id}`)
    revalidatePath('/me/attendance')
    revalidatePath('/dashboard')
    return r
  })
}

export async function getLateForReviewAction(id: unknown) {
  return runAction(uuid, id, (actor, d) => late.getLateForReview(actor, d))
}

export async function reviewLateAction(input: unknown) {
  return runAction(lateReviewSchema, input, async (actor, d) => {
    const r = await late.reviewExplanations(actor, d)
    revalidatePath('/inbox')
    revalidatePath('/dashboard')
    return r
  })
}

export async function reassignLateAction(input: unknown) {
  return runAction(reassignSchema, input, async (actor, d) => {
    const r = await late.reassignApprover(actor, d)
    revalidatePath('/attendance/late')
    return r
  }, { roles: ['HR'] })
}

// ───── Nhập chấm công ─────
export async function previewAttendanceImportAction(input: unknown) {
  return runAction(attendancePreviewSchema, input, (actor, d) => imp.previewAttendanceImport(actor, d), { roles: ['HR'] })
}

export async function createAttendanceImportAction(input: unknown) {
  return runAction(attendanceImportSchema, input, async (actor, d) => {
    const r = await imp.createAttendanceImport(actor, d)
    revalidatePath('/attendance/imports')
    return r
  }, { roles: ['HR'] })
}

export async function getImportStatusAction(id: unknown) {
  return runAction(uuid, id, async (actor, d) => {
    const r = await imp.getImport(actor, d)
    return { status: r.status }
  }, { roles: ['HR'] })
}

export async function retryImportAction(id: unknown) {
  return runAction(uuid, id, async (actor, d) => {
    const r = await imp.getImport(actor, d)
    if (r.status !== 'FAILED') return null
    await imp.enqueueImport(d)
    revalidatePath(`/attendance/imports/${d}`)
    return null
  }, { roles: ['HR'] })
}

export async function assignAttendanceCodeAction(input: unknown) {
  return runAction(assignCodeSchema, input, async (actor, d) => {
    await imp.assignAttendanceCode(actor, d)
    return null
  }, { roles: ['HR'] })
}

// ───── Nghỉ có phép ─────
export async function upsertLeaveAction(input: unknown) {
  return runAction(leaveSchema, input, async (actor, d) => {
    const r = await att.upsertLeave(actor, d)
    revalidatePath('/attendance/leaves')
    return r
  }, { roles: ['HR'] })
}

export async function deleteLeaveAction(id: unknown) {
  return runAction(uuid, id, async (actor, d) => {
    await att.deleteLeave(actor, d)
    revalidatePath('/attendance/leaves')
    return null
  }, { roles: ['HR'] })
}

export async function previewLeaveImportAction(fileId: unknown) {
  return runAction(uuid, fileId, async (actor, id) => {
    const p = await li.previewLeaveImport(actor, id)
    return { rows: p.rows.map(({ row, code, fullName, detail, action, errors }) => ({ row, code, fullName, detail, action, errors })), total: p.total, creates: p.creates, skips: p.skips, errors: p.errors }
  }, { roles: ['HR'] })
}

export async function importLeavesAction(fileId: unknown) {
  return runAction(uuid, fileId, async (actor, id) => {
    const r = await li.importLeaves(actor, id)
    revalidatePath('/attendance/leaves')
    revalidatePath('/attendance/late')
    return {
      total: r.total,
      created: r.created,
      skipped: r.skipped,
      failed: r.failed,
      errorFileId: r.errorFileId,
      note: r.cancelled ? `${r.cancelled} lượt đi trễ trùng ngày nghỉ đã được hủy.` : undefined,
    }
  }, { roles: ['HR'] })
}

// ───── Ca, ngày lễ ─────
export async function upsertShiftAction(input: unknown) {
  return runAction(shiftSchema, input, async (actor, d) => {
    await att.upsertShift(actor, d)
    revalidatePath('/admin/shifts')
    return null
  }, { roles: ['ADMIN'] })
}

export async function addShiftAssignmentAction(input: unknown) {
  return runAction(shiftAssignmentSchema, input, async (actor, d) => {
    await att.addShiftAssignment(actor, d)
    revalidatePath('/admin/shifts')
    return null
  }, { roles: ['ADMIN'] })
}

export async function removeShiftAssignmentAction(id: unknown) {
  return runAction(uuid, id, async (actor, d) => {
    await att.removeShiftAssignment(actor, d)
    revalidatePath('/admin/shifts')
    return null
  }, { roles: ['ADMIN'] })
}

export async function upsertHolidayAction(input: unknown) {
  return runAction(holidaySchema.extend({ originalDate: dateKey.nullable().optional() }), input, async (actor, d) => {
    await att.upsertHoliday(actor, { date: d.date, name: d.name, kind: d.kind }, d.originalDate)
    revalidatePath('/admin/holidays')
    return null
  }, { roles: ['ADMIN', 'HR'] })
}

export async function deleteHolidayAction(date: unknown) {
  return runAction(z.object({ date: dateKey }), date, async (actor, d) => {
    await att.deleteHoliday(actor, d.date)
    revalidatePath('/admin/holidays')
    return null
  }, { roles: ['ADMIN', 'HR'] })
}
