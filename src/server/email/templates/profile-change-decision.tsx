import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function ProfileChangeDecisionEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem hồ sơ" link={data.link} deadline={undefined} details={[['Nội dung', data.nhom], ['Kết quả', data.ket_qua], ['Ghi chú', data.ghi_chu]]} />
}
