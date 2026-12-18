import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { listCatalogs } from '@/server/services/catalogs'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { LinkTabs } from '@/components/ui/tabs'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { AwardTypeDialog, CountryDialog, DeleteCatalogButton, LateReasonDialog, UnionOrgDialog } from '@/components/admin/catalog-editors'
import { DEPENDENT_RELATIONS } from '@/lib/constants'

export const metadata: Metadata = { title: 'Danh mục' }

const TABS = [
  ['unions', 'Tổ chức đoàn thể'],
  ['awards', 'Danh hiệu'],
  ['reasons', 'Nhóm lý do trễ'],
  ['countries', 'Quốc gia'],
  ['relations', 'Quan hệ thân nhân'],
] as const
type Tab = (typeof TABS)[number][0]
const CYCLE = { YEAR: 'Năm', HALF_YEAR: '6 tháng', ADHOC: 'Theo đợt' } as const
const WINDOW = { YEAR: 'cả năm', HALF_YEAR_1: '6 tháng đầu năm' } as const

function State({ active }: { active: boolean }) {
  return active ? <Badge tone="success">Đang dùng</Badge> : <Badge tone="neutral">Đã ẩn</Badge>
}

function ruleText(r: unknown) {
  if (!r) return 'Chưa cấu hình tiêu chí'
  const x = r as { window: keyof typeof WINDOW; requireAllMonthsRated?: boolean; maxCountC?: number; minCountA?: number }
  return [
    `Trong ${WINDOW[x.window]}`,
    x.requireAllMonthsRated ? 'xếp loại đủ các tháng' : null,
    x.minCountA != null ? `≥ ${x.minCountA} tháng A` : null,
    x.maxCountC != null ? (x.maxCountC === 0 ? 'không có tháng C' : `≤ ${x.maxCountC} tháng C`) : null,
  ]
    .filter(Boolean)
    .join(', ')
}

export default async function CatalogsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const actor = await requirePageActor({ roles: ['ADMIN'] })
  const sp = await searchParams
  const tab: Tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as Tab) : 'unions'
  const data = await listCatalogs(actor)
  const counts: Record<Tab, number> = { unions: data.unions.length, awards: data.awards.length, reasons: data.reasons.length, countries: data.countries.length, relations: DEPENDENT_RELATIONS.length }
  const action = { unions: <UnionOrgDialog />, awards: <AwardTypeDialog options={data.awards.map((a) => ({ id: a.id, name: a.name }))} />, reasons: <LateReasonDialog />, countries: <CountryDialog />, relations: null }[tab]
  return (
    <div className="space-y-6">
      <PageHeader title="Danh mục" crumbs={[{ label: 'Quản trị' }, { label: 'Danh mục' }]} description="Mục đã được dùng chỉ ẩn được (không xóa) để giữ dữ liệu cũ; mục chưa dùng xóa được." actions={action} />
      <LinkTabs active={tab} tabs={TABS.map(([key, label]) => ({ key, label, href: `/admin/catalogs?tab=${key}`, count: counts[key] }))} />
      <Card className="p-0">
        <div className="overflow-x-auto">
          {tab === 'unions' ? (
            <Table>
              <THead>
                <TR>
                  <TH>Mã</TH>
                  <TH>Tên</TH>
                  <TH>Điều kiện</TH>
                  <TH className="text-right">Thành viên (mọi trạng thái)</TH>
                  <TH>Trạng thái</TH>
                  <TH className="text-right">Thao tác</TH>
                </TR>
              </THead>
              <TBody>
                {data.unions.map((u) => (
                  <TR key={u.id}>
                    <TD className="font-mono text-xs">{u.code}</TD>
                    <TD className="font-medium">
                      {u.name} {u.isParty ? <Badge tone="warning">Đảng · nhạy cảm</Badge> : null}
                    </TD>
                    <TD className="text-sm text-muted-foreground">{[u.genderRestriction === 'FEMALE' ? 'Chỉ nữ' : u.genderRestriction === 'MALE' ? 'Chỉ nam' : null, u.maxAgeYears ? `đến ${u.maxAgeYears} tuổi` : null].filter(Boolean).join(', ') || '—'}</TD>
                    <TD className="text-right tabular-nums">{u.used}</TD>
                    <TD>
                      <State active={u.isActive} />
                    </TD>
                    <TD className="text-right whitespace-nowrap">
                      <UnionOrgDialog initial={{ id: u.id, code: u.code, name: u.name, isParty: u.isParty, genderRestriction: u.genderRestriction, maxAgeYears: u.maxAgeYears, sortOrder: u.sortOrder, isActive: u.isActive }} />
                      <DeleteCatalogButton kind="unions" id={u.id} label={u.name} used={u.used} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : null}
          {tab === 'awards' ? (
            <Table>
              <THead>
                <TR>
                  <TH>Mã</TH>
                  <TH>Danh hiệu</TH>
                  <TH>Chu kỳ</TH>
                  <TH>Tiêu chí gợi ý</TH>
                  <TH className="text-right">Đã khen</TH>
                  <TH>Trạng thái</TH>
                  <TH className="text-right">Thao tác</TH>
                </TR>
              </THead>
              <TBody>
                {data.awards.map((a) => (
                  <TR key={a.id}>
                    <TD className="font-mono text-xs">{a.code}</TD>
                    <TD className="font-medium">
                      {a.name}
                      {a.target === 'FAMILY' ? <span className="ml-1 text-xs text-muted-foreground">(gia đình)</span> : null}
                    </TD>
                    <TD>{CYCLE[a.cycle]}</TD>
                    <TD className="max-w-80 text-sm">
                      {ruleText(a.eligibilityRule)}
                      {a.requiresName ? <span className="block text-xs text-muted-foreground">Yêu cầu: {a.requiresName} cùng năm</span> : null}
                    </TD>
                    <TD className="text-right tabular-nums">{a.used}</TD>
                    <TD>
                      <State active={a.isActive} />
                    </TD>
                    <TD className="text-right whitespace-nowrap">
                      <AwardTypeDialog
                        used={a.used}
                        options={data.awards.map((o) => ({ id: o.id, name: o.name }))}
                        initial={{
                          id: a.id,
                          code: a.code,
                          name: a.name,
                          cycle: a.cycle,
                          target: a.target,
                          requiresAwardTypeId: a.requiresAwardTypeId,
                          eligibilityRule: a.eligibilityRule ? { requireAllMonthsRated: true, maxCountC: null, minCountA: null, ...(a.eligibilityRule as object) } as never : null,
                          sortOrder: a.sortOrder,
                          isActive: a.isActive,
                        }}
                      />
                      <DeleteCatalogButton kind="awards" id={a.id} label={a.name} used={a.used} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : null}
          {tab === 'reasons' ? (
            <Table>
              <THead>
                <TR>
                  <TH>Mã</TH>
                  <TH>Tên</TH>
                  <TH>Giờ đến thực tế</TH>
                  <TH className="text-right">Đã dùng</TH>
                  <TH>Trạng thái</TH>
                  <TH className="text-right">Thao tác</TH>
                </TR>
              </THead>
              <TBody>
                {data.reasons.map((r) => (
                  <TR key={r.code}>
                    <TD className="font-mono text-xs">{r.code}</TD>
                    <TD className="font-medium">{r.name}</TD>
                    <TD>{r.requiresActualTime ? 'Bắt buộc' : '—'}</TD>
                    <TD className="text-right tabular-nums">{r.used}</TD>
                    <TD>
                      <State active={r.isActive} />
                    </TD>
                    <TD className="text-right whitespace-nowrap">
                      <LateReasonDialog initial={{ code: r.code, name: r.name, requiresActualTime: r.requiresActualTime, sortOrder: r.sortOrder, isActive: r.isActive }} />
                      <DeleteCatalogButton kind="reasons" id={r.code} label={r.name} used={r.used} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : null}
          {tab === 'countries' ? (
            <Table>
              <THead>
                <TR>
                  <TH>Mã</TH>
                  <TH>Tên</TH>
                  <TH className="text-right">Số chuyến</TH>
                  <TH>Trạng thái</TH>
                  <TH className="text-right">Thao tác</TH>
                </TR>
              </THead>
              <TBody>
                {data.countries.length === 0 ? <EmptyRow colSpan={5}>Chưa có quốc gia.</EmptyRow> : null}
                {data.countries.map((c) => (
                  <TR key={c.code}>
                    <TD className="font-mono text-xs">{c.code}</TD>
                    <TD className="font-medium">{c.nameVi}</TD>
                    <TD className="text-right tabular-nums">{c.used}</TD>
                    <TD>
                      <State active={c.isActive} />
                    </TD>
                    <TD className="text-right whitespace-nowrap">
                      <CountryDialog initial={{ code: c.code, nameVi: c.nameVi, isActive: c.isActive }} />
                      <DeleteCatalogButton kind="countries" id={c.code} label={c.nameVi} used={c.used} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : null}
          {tab === 'relations' ? (
            <div className="space-y-3 p-4">
              <p className="text-sm text-muted-foreground">Danh sách quan hệ thân nhân cố định theo hồ sơ BHXH/BHYT (6 tài liệu không mô tả bảng riêng). Cần thêm quan hệ mới → bổ sung trong mã nguồn (src/lib/constants.ts).</p>
              <ul className="flex flex-wrap gap-2">
                {DEPENDENT_RELATIONS.map((r) => (
                  <li key={r}>
                    <Badge tone="neutral">{r}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  )
}
