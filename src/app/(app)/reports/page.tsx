import type { Metadata } from 'next'
import { Award, CalendarClock, CalendarPlus, ClipboardCheck, Clock3, FileSpreadsheet, Flag, Plane, Users } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { reportOptions } from '@/server/services/reports'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { todayKey } from '@/lib/time'

export const metadata: Metadata = { title: 'Báo cáo' }

type Opts = Awaited<ReturnType<typeof reportOptions>>

function UnitSelect({ id, units }: { id: string; units: Opts['units'] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Đơn vị</Label>
      <NativeSelect id={id} name="unit" defaultValue="">
        <option value="">Toàn đơn vị</option>
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {'\u00A0\u00A0'.repeat(u.depth)}
            {u.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  )
}

function MonthInput({ id, value }: { id: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Tháng</Label>
      <Input id={id} type="month" name="month" defaultValue={value} required />
    </div>
  )
}

function YearSelect({ id, years, all }: { id: string; years: number[]; all?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Năm</Label>
      <NativeSelect id={id} name="year" defaultValue={all ? '' : String(years[1])}>
        {all ? <option value="">Mọi năm</option> : null}
        {years.map((y) => (
          <option key={y}>{y}</option>
        ))}
      </NativeSelect>
    </div>
  )
}

function Report({ report, icon, title, desc, children }: { report: string; icon: React.ReactNode; title: string; desc: string; children?: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="rounded-md bg-accent p-2 text-primary [&_svg]:size-5" aria-hidden>
          {icon}
        </span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{desc}</p>
        </div>
      </div>
      <form action={`/api/exports/${report}`} method="get" className="mt-auto grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] sm:items-end">
        {children}
        <Button type="submit" variant="outline">
          <FileSpreadsheet aria-hidden /> Xuất Excel
        </Button>
      </form>
    </Card>
  )
}

export default async function ReportsPage() {
  const actor = await requirePageActor({ roles: ['HR', 'LEADER'] })
  const o = await reportOptions(actor)
  const today = todayKey()
  const thisMonth = today.slice(0, 7)
  const y = Number(today.slice(0, 4))
  const years = [y + 1, y, y - 1, y - 2, y - 3]
  const lastClosed = o.periods.find((p) => p.closed)?.month ?? o.periods[0]?.month
  return (
    <div className="space-y-6">
      <PageHeader title="Báo cáo" description="Xuất Excel theo bộ lọc. Mỗi lần xuất được ghi nhật ký; trường nhạy cảm chỉ có khi bạn được cấp quyền xem." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Report report="employees" icon={<Users />} title="Danh sách nhân sự" desc={o.pii ? 'Kèm CCCD, địa chỉ thường trú, mã BHXH (bạn có quyền pii.view).' : 'Thông tin cơ bản, đơn vị, đoàn thể. Không gồm CCCD/địa chỉ.'}>
          <UnitSelect id="r-emp-unit" units={o.units} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-emp-status">Trạng thái</Label>
            <NativeSelect id="r-emp-status" name="status" defaultValue="ACTIVE">
              <option value="ACTIVE">Đang làm việc</option>
              <option value="LEFT">Đã nghỉ việc</option>
              <option value="">Tất cả</option>
            </NativeSelect>
          </div>
        </Report>
        <Report report="unions" icon={<Flag />} title="Danh sách đoàn thể" desc="Thành viên đang sinh hoạt của một tổ chức, kèm chi đoàn/chi bộ, chức vụ, ngày gia nhập.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-union-org">Tổ chức</Label>
            <NativeSelect id="r-union-org" name="org" defaultValue={o.orgs[0]?.code}>
              {o.orgs.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </Report>
        <Report report="trips" icon={<Plane />} title="Sổ công tác nước ngoài" desc="Chuyến công tác, quốc gia, người đi, trạng thái và tình trạng nộp báo cáo.">
          <YearSelect id="r-trip-year" years={years} all />
          <input type="hidden" name="tab" value="all" />
        </Report>
        <Report report="awards" icon={<Award />} title="Danh sách khen thưởng" desc="Danh hiệu, đợt, số/ngày quyết định, tiền thưởng.">
          <YearSelect id="r-award-year" years={years} all />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-award-type">Danh hiệu</Label>
            <NativeSelect id="r-award-type" name="type" defaultValue="">
              <option value="">Mọi danh hiệu</option>
              {o.types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </Report>
        <Report report="ratings" icon={<ClipboardCheck />} title="Bảng xếp loại tháng" desc="Gợi ý, kết quả A/B/C, nhận xét, người xếp loại của một kỳ.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="r-rating-month">Kỳ</Label>
            <NativeSelect id="r-rating-month" name="month" defaultValue={lastClosed}>
              {o.periods.map((p) => (
                <option key={p.month} value={p.month}>
                  Tháng {p.month.slice(5)}/{p.month.slice(0, 4)}
                  {p.closed ? '' : ' (chưa chốt)'}
                </option>
              ))}
            </NativeSelect>
          </div>
        </Report>
        <Report report="attendance" icon={<CalendarClock />} title="Tổng hợp chấm công" desc="Ngày công, vắng, lượt trễ, tổng phút trễ, mức cảnh báo theo người.">
          <MonthInput id="r-att-month" value={thisMonth} />
          <UnitSelect id="r-att-unit" units={o.units} />
        </Report>
        <Report report="late" icon={<Clock3 />} title="Thống kê đi trễ & giải trình" desc="Sheet tổng hợp theo người và sheet chi tiết từng lượt (lý do, giải trình, kết quả duyệt).">
          <MonthInput id="r-late-month" value={thisMonth} />
          <UnitSelect id="r-late-unit" units={o.units} />
        </Report>
        <Report report="makeup" icon={<CalendarPlus />} title="Công bù" desc="Đăng ký công bù: ngày cần bù, buổi làm bù, phút đăng ký/thực tế, kết quả duyệt.">
          <MonthInput id="r-mk-month" value={thisMonth} />
          <UnitSelect id="r-mk-unit" units={o.units} />
        </Report>
      </div>
    </div>
  )
}
