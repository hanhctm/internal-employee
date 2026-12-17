import nodemailer, { type Transporter } from 'nodemailer'

let cached: Transporter | null = null

export function getTransport(): Transporter {
  if (cached) return cached
  const user = process.env.SMTP_USER || undefined
  cached = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_SECURE === 'true',
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? '' } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  })
  return cached
}

export const emailFrom = () => (process.env.EMAIL_FROM || '"Nhân sự nội bộ" <noreply@donvi.vn>').replace(/\\"/g, '"')
export const appUrl = (path = '') => `${(process.env.APP_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '')}${path}`
