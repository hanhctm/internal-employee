import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function MakeupRequestDecisionEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem đăng ký" link={data.link} deadline={undefined} details={[['Kết quả', data.ket_qua], ['Ghi chú', data.ghi_chu]]} />
}
