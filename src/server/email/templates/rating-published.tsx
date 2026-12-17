import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function RatingPublishedEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Xem kết quả" link={data.link} deadline={undefined} details={[['Tháng', data.thang]]} />
}
