import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function LateExplanationDecisionEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem chi tiết" link={data.link} deadline={undefined} details={[['Ngày', data.ngay], ['Kết quả', data.ket_qua], ['Ghi chú', data.ghi_chu]]} />
}
