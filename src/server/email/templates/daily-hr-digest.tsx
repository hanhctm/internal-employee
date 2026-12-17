import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function DailyHrDigestEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Mở trang tổng quan" link={data.link} deadline={undefined} details={(data.chi_tiet ?? '').split('\n').filter(Boolean).map((l) => { const [k, v] = l.split('|'); return [k ?? '', v] as [string, string | undefined] })} />
}
