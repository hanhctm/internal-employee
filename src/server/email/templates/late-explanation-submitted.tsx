import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function LateExplanationSubmittedEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem và duyệt" link={data.link} deadline={data.han} details={[['Nhân viên', data.nhan_vien], ['Ngày', data.ngay], ['Số phút trễ', data.so_phut ? data.so_phut + ' phút' : undefined], ['Lý do', data.ly_do]]} />
}
