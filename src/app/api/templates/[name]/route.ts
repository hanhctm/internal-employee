import { requireApiActor } from '@/server/auth'
import { buildEmployeeTemplate } from '@/server/services/employee-import'
import { buildMembershipTemplate } from '@/server/services/membership-import'
import { buildLeaveTemplate } from '@/server/services/leave-import'
import { xlsxResponse } from '@/server/excel'

export const dynamic = 'force-dynamic'

/** GET /api/templates/[name].xlsx — file mẫu nhập liệu (HR). */
export async function GET(_: Request, ctx: { params: Promise<{ name: string }> }) {
  const actor = await requireApiActor({ roles: ['HR'] })
  if (actor instanceof Response) return actor
  const { name } = await ctx.params
  if (name === 'employees.xlsx') return xlsxResponse(await buildEmployeeTemplate(), 'mau-nhap-ho-so-nhan-vien.xlsx')
  if (name === 'unions.xlsx') return xlsxResponse(await buildMembershipTemplate(actor), 'mau-nhap-doan-the.xlsx')
  if (name === 'leaves.xlsx') return xlsxResponse(await buildLeaveTemplate(), 'mau-nhap-nghi-phep.xlsx')
  return Response.json({ error: 'Không có file mẫu này.' }, { status: 404 })
}
