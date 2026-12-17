import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function MakeupRequestSubmittedEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem và duyệt" link={data.link} deadline={undefined} details={[['Nhân viên', data.nhan_vien], ['Số phút cần bù', data.so_phut], ['Số buổi', data.so_buoi], ['Buổi đầu tiên', data.ngay]]} />
}
