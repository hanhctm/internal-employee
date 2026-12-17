import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function LateWarningEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem bảng công" link={data.link} deadline={undefined} details={[['Nhân viên', data.nhan_vien], ['Tháng', data.thang], ['Mức cảnh báo', data.muc], ['Lượt trễ tính ngưỡng', data.so_luot], ['Tổng số phút', data.tong_phut]]} />
}
