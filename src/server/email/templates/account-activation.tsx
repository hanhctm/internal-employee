import * as React from 'react'
import { EmailLayout, type EmailProps } from '../layout'

export default function AccountActivationEmail({ intro, data }: EmailProps) {
  return <EmailLayout intro={intro} button="Kích hoạt tài khoản" link={data.link} deadline={data.han} details={[['Email đăng nhập', data.email]]} />
}
