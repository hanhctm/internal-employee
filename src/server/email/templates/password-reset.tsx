import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function PasswordResetEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Đặt mật khẩu mới" link={data.link} deadline={data.han} details={[]} />
}
