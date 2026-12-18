'use client'

import * as React from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'

/** Design System 8: màu lấy từ token --chart-*, trục/lưới --border, chữ trục text-xs muted, số vi-VN. */
const GRADE_COLOR = { A: 'var(--chart-a)', B: 'var(--chart-b)', C: 'var(--chart-c)' } as const
const GRADES = ['A', 'B', 'C'] as const
type Grade = (typeof GRADES)[number]
type Counts = Record<Grade, number>

const nf = new Intl.NumberFormat('vi-VN')
const pf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const axisTick = { fontSize: 12, fill: 'var(--muted-foreground)' }
const monthShort = (ym: string) => `${ym.slice(5)}/${ym.slice(2, 4)}`
const total = (c: Counts) => c.A + c.B + c.C
const pct = (n: number, t: number) => (t ? (n / t) * 100 : 0)

function ChartCard({ title, sub, table, children }: { title: string; sub?: string; table: React.ReactNode; children: React.ReactNode }) {
  const [showTable, setShowTable] = React.useState(false)
  const id = React.useId()
  return (
    <Card className="space-y-3">
      <CardHeader className="mb-0 items-start">
        <div>
          <CardTitle>{title}</CardTitle>
          {sub ? <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p> : null}
        </div>
        <Button variant="ghost" size="sm" aria-expanded={showTable} aria-controls={id} onClick={() => setShowTable((v) => !v)}>
          {showTable ? 'Xem biểu đồ' : 'Xem bảng số liệu'}
        </Button>
      </CardHeader>
      <div id={id}>{showTable ? <div className="overflow-x-auto">{table}</div> : <div aria-hidden>{children}</div>}</div>
    </Card>
  )
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Chú giải">
      {GRADES.map((g) => (
        <li key={g} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: GRADE_COLOR[g] }} aria-hidden />
          Loại {g}
        </li>
      ))}
    </ul>
  )
}

type TipPayload = { payload: Counts & { label: string } }
function GradeTooltip({ active, payload }: { active?: boolean; payload?: TipPayload[] }) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const t = total(row)
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-foreground">{row.label}</p>
      {[...GRADES].reverse().map((g) => (
        <p key={g} className="flex items-center gap-1.5 tabular-nums text-foreground">
          <span className="size-2 rounded-sm" style={{ background: GRADE_COLOR[g] }} aria-hidden />
          {g}: {nf.format(row[g])} người ({pf.format(pct(row[g], t))}%)
        </p>
      ))}
    </div>
  )
}

/** Nhãn % trong đoạn cột khi đoạn ≥ 8% (chữ trắng trên nền màu). */
const insideLabel = (key: Grade) =>
  function Label(props: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: unknown }) {
    const value = Number(props.value ?? 0)
    const x = Number(props.x ?? 0)
    const y = Number(props.y ?? 0)
    const w = Number(props.width ?? 0)
    const h = Number(props.height ?? 0)
    if (value < 8 || h < 14 || w < 26) return null
    return (
      <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill="#FFFFFF" data-grade={key}>
        {pf.format(value)}%
      </text>
    )
  }

function GradeTable({ rows, first }: { rows: (Counts & { label: string })[]; first: string }) {
  return (
    <Table>
      <THead>
        <TR>
          <TH>{first}</TH>
          {GRADES.map((g) => (
            <TH key={g} className="text-right">
              Loại {g}
            </TH>
          ))}
          <TH className="text-right">Tổng</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TR key={r.label}>
            <TD>{r.label}</TD>
            {GRADES.map((g) => (
              <TD key={g} className="text-right tabular-nums">
                {nf.format(r[g])} ({pf.format(pct(r[g], total(r)))}%)
              </TD>
            ))}
            <TD className="text-right tabular-nums">{nf.format(total(r))}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  )
}

const withShares = <T extends Counts>(r: T) => {
  const t = total(r)
  return { ...r, pA: pct(r.A, t), pB: pct(r.B, t), pC: pct(r.C, t) }
}

/** Cột chồng 100%, 6 tháng; A dưới cùng, C trên cùng. */
export function RatingTrendChart({ data }: { data: (Counts & { month: string })[] }) {
  const rows = data.map((d) => withShares({ ...d, label: `Tháng ${d.month.slice(5)}/${d.month.slice(0, 4)}`, short: monthShort(d.month) }))
  return (
    <ChartCard title="Tỷ lệ A/B/C theo tháng" sub={`${rows.length} kỳ đã chốt gần nhất`} table={<GradeTable rows={rows} first="Tháng" />}>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Chưa có kỳ xếp loại nào được chốt.</p>
      ) : (
        <>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart accessibilityLayer={false} data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="short" tick={axisTick} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip content={<GradeTooltip />} cursor={{ fill: 'var(--muted)', opacity: 0.5 }} />
                {GRADES.map((g) => (
                  <Bar key={g} dataKey={`p${g}`} stackId="r" fill={GRADE_COLOR[g]} stroke="var(--card)" strokeWidth={2} maxBarSize={40} radius={g === 'C' ? [4, 4, 0, 0] : 0} isAnimationActive={false}>
                    <LabelList dataKey={`p${g}`} content={insideLabel(g)} />
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Legend />
        </>
      )}
    </ChartCard>
  )
}

/** Cột ngang chồng 100% theo bộ phận, sắp theo tỷ lệ C giảm dần. */
export function RatingByUnitChart({ data }: { data: { month: string; units: (Counts & { unit: string })[] } | null }) {
  const rows = (data?.units ?? []).map((u) => withShares({ ...u, label: u.unit }))
  const sub = data ? `Kỳ đã chốt tháng ${data.month.slice(5)}/${data.month.slice(0, 4)} · sắp theo tỷ lệ C` : undefined
  return (
    <ChartCard title="Xếp loại theo bộ phận" sub={sub} table={<GradeTable rows={rows} first="Bộ phận" />}>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Chưa có kỳ xếp loại nào được chốt.</p>
      ) : (
        <>
          <div style={{ height: Math.max(160, rows.length * 40 + 40) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart accessibilityLayer={false} data={rows} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 0 }} barCategoryGap="28%">
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={150} tick={axisTick} axisLine={{ stroke: 'var(--border)' }} tickLine={false} interval={0} />
                <Tooltip content={<GradeTooltip />} cursor={{ fill: 'var(--muted)', opacity: 0.5 }} />
                {GRADES.map((g) => (
                  <Bar key={g} dataKey={`p${g}`} stackId="u" fill={GRADE_COLOR[g]} stroke="var(--card)" strokeWidth={2} maxBarSize={24} radius={g === 'C' ? [0, 4, 4, 0] : 0} isAnimationActive={false}>
                    <LabelList dataKey={`p${g}`} content={insideLabel(g)} />
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Legend />
        </>
      )}
    </ChartCard>
  )
}

/** Cột đơn 12 tháng (--chart-1) + đường nét đứt = trung bình 12 tháng. */
export function LateTrendChart({ data }: { data: { month: string; count: number }[] }) {
  const avg = data.length ? data.reduce((s, d) => s + d.count, 0) / data.length : 0
  const rows = data.map((d) => ({ ...d, short: monthShort(d.month), label: `Tháng ${d.month.slice(5)}/${d.month.slice(0, 4)}` }))
  const avgText = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(avg)
  const table = (
    <Table>
      <THead>
        <TR>
          <TH>Tháng</TH>
          <TH className="text-right">Lượt đi trễ</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TR key={r.month}>
            <TD>{r.label}</TD>
            <TD className="text-right tabular-nums">{nf.format(r.count)}</TD>
          </TR>
        ))}
        <TR>
          <TD className="font-medium">Trung bình 12 tháng</TD>
          <TD className="text-right font-medium tabular-nums">{avgText}</TD>
        </TR>
      </TBody>
    </Table>
  )
  return (
    <ChartCard title="Lượt đi trễ theo tháng" sub="12 tháng gần nhất, không tính lượt đã hủy" table={table}>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={rows} margin={{ top: 20, right: 8, bottom: 0, left: -16 }} barCategoryGap="25%">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="short" tick={axisTick} axisLine={{ stroke: 'var(--border)' }} tickLine={false} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tickFormatter={(v: number) => nf.format(v)} tick={axisTick} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.5 }}
              content={({ active, payload }) => {
                const p = payload?.[0]
                if (!active || !p) return null
                return (
                  <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
                    <p className="font-medium text-foreground">{(p.payload as (typeof rows)[number]).label}</p>
                    <p className="tabular-nums text-foreground">
                      {nf.format(Number(p.value))} lượt · TB {avgText}
                    </p>
                  </div>
                )
              }}
            />
            <Bar dataKey="count" fill="var(--chart-1)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            {avg > 0 ? (
              <ReferenceLine y={avg} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="6 4" ifOverflow="extendDomain" label={{ value: `Trung bình ${avgText}`, position: 'insideBottomLeft', fontSize: 11, fill: 'var(--muted-foreground)' }} />
            ) : null}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
