import { requireApiActor } from '@/server/auth'
import { buildEmployeeTemplate } from '@/server/services/employee-import'
import { xlsxResponse } from '@/server/excel'

export const dynamic = 'force-dynamic'

/** GET /api/templates/[name].xlsx — file mẫu nhập liệu (HR). */
export async function GET(_: Request, ctx: { params: Promise<{ name: string }> }) {
  const actor = await requireApiActor({ roles: ['HR'] })
  if (actor instanceof Response) return actor
  const { name } = await ctx.params
  if (name === 'employees.xlsx') return xlsxResponse(await buildEmployeeTemplate(), 'mau-nhap-ho-so-nhan-vien.xlsx')
  return Response.json({ error: 'Không có file mẫu này.' }, { status: 404 })
}
