import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function TripReportDueEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Nộp báo cáo" link={data.link} deadline={data.han} details={[['Quyết định', data.so_quyet_dinh], ['Quốc gia', data.quoc_gia]]} />
}
