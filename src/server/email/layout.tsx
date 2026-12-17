import * as React from 'react'
import { Body, Button, Container, Head, Hr, Html, Preview, Section, Text } from '@react-email/components'

export type EmailProps = {
  /** Đoạn mở đầu đã thay biến, lấy từ bảng email_templates (ADMIN sửa được). */
  intro: string
  /** Dữ liệu gốc của mail (biến {{...}}). */
  data: Record<string, string>
}

export type LayoutProps = {
  intro: string
  button: string
  link?: string
  details?: [string, string | undefined][]
  deadline?: string
}

const orgName = () => process.env.NEXT_PUBLIC_ORG_NAME || 'Internal Employee'

/** Khung mail chung: tên đơn vị, đoạn intro, bảng chi tiết, 1 nút, hạn chót, chân trang. Tương thích Outlook (bảng + inline style). */
export function EmailLayout({ intro, button, link, details, deadline }: LayoutProps) {
  const rows = (details ?? []).filter((r): r is [string, string] => Boolean(r[1]))
  return (
    <Html lang="vi">
      <Head />
      <Preview>{intro.slice(0, 120)}</Preview>
      <Body style={{ backgroundColor: '#F4F6F9', fontFamily: 'Arial, Helvetica, sans-serif', margin: 0, padding: '24px 0' }}>
        <Container style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, maxWidth: 560, padding: 0 }}>
          <Section style={{ backgroundColor: '#0B4F8A', borderRadius: '8px 8px 0 0', padding: '16px 24px' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: 700, margin: 0 }}>{orgName()}</Text>
            <Text style={{ color: '#CFE0F2', fontSize: 12, margin: 0 }}>Hệ thống Nhân sự nội bộ</Text>
          </Section>
          <Section style={{ padding: '24px' }}>
            {intro.split('\n').map((p, i) => (
              <Text key={i} style={{ color: '#0F172A', fontSize: 15, lineHeight: '24px', margin: '0 0 12px' }}>
                {p}
              </Text>
            ))}
            {rows.length > 0 ? (
              <table role="presentation" cellPadding={0} cellSpacing={0} style={{ borderCollapse: 'collapse', margin: '8px 0 16px', width: '100%' }}>
                <tbody>
                  {rows.map(([k, v]) => (
                    <tr key={k}>
                      <td style={{ borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: 13, padding: '8px 12px 8px 0', width: '40%' }}>{k}</td>
                      <td style={{ borderBottom: '1px solid #E2E8F0', color: '#0F172A', fontSize: 13, fontWeight: 600, padding: '8px 0' }}>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {deadline ? (
              <Text style={{ backgroundColor: '#FEF3C7', borderRadius: 6, color: '#92400E', fontSize: 14, fontWeight: 600, margin: '0 0 16px', padding: '10px 12px' }}>
                Hạn chót: {deadline}
              </Text>
            ) : null}
            {link ? (
              <Button
                href={link}
                style={{ backgroundColor: '#0B4F8A', borderRadius: 6, color: '#FFFFFF', display: 'inline-block', fontSize: 15, fontWeight: 600, padding: '12px 20px', textDecoration: 'none' }}
              >
                {button}
              </Button>
            ) : null}
          </Section>
          <Hr style={{ borderColor: '#E2E8F0', margin: 0 }} />
          <Section style={{ padding: '12px 24px 16px' }}>
            <Text style={{ color: '#64748B', fontSize: 12, lineHeight: '18px', margin: 0 }}>
              Mail tự động, vui lòng không trả lời. Nếu nút không bấm được, sao chép liên kết sau vào trình duyệt: {link}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
