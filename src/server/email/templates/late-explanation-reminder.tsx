import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function LateExplanationReminderEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Giải trình ngay" link={data.link} deadline={data.han_giai_trinh} details={[['Ngày', data.ngay], ['Số phút trễ', data.so_phut ? data.so_phut + ' phút' : undefined]]} />
}
