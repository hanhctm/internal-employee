import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function RatingPeriodOpenEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xếp loại ngay" link={data.link} deadline={data.han} details={[['Tháng', data.thang], ['Số người cần xếp loại', data.so_nguoi]]} />
}
