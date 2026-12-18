import { expect, test } from '@playwright/test'
import { asUser, attendanceXlsx, linkInMail, login, mails, mobile, noHorizontalOverflow, sleep, todayVN, waitMail } from './helpers'
import { importAttendance } from './pages/attendance-import'
import { acceptLate } from './pages/inbox'
import { explainLate } from './pages/late'

/**
 * Tech Stack 10.2 — luồng 1 và 2:
 * HR nhập file → lượt trễ → mail trong Mailpit → nhân viên bấm link, giải trình → quản lý duyệt → mail kết quả;
 * nhập lại cùng file → không có mail mới.
 * Dữ liệu: nv05 (mã CC 1011, quản lý = manager) vào 07:42:10 hôm nay; ca 07:30, ân hạn 5 phút.
 */
test.describe.serial('Nhập chấm công → giải trình → duyệt', () => {
  const t = todayVN()
  const q = `to:nv05@donvi.vn subject:"${t.vn}"`
  const lateSubject = /^\[Nhân sự\] Giải trình đi trễ ngày/
  const resultSubject = /^\[Nhân sự\] Kết quả giải trình đi trễ ngày/
  let file = ''

  test.beforeAll(async () => {
    test.skip([0, 6].includes(new Date(`${t.key}T12:00:00+07:00`).getDay()), 'Luồng cần hôm nay là ngày làm việc')
    file = await attendanceXlsx(`cc-${t.key}.xlsx`, [
      ['1011', t.vn, '07:42:10 16:40'],
      ['1016', t.vn, '07:31 16:35'],
      ['9999', t.vn, '07:50'],
    ])
  })

  test('HR nhập file, nhân viên nhận mail và giải trình, quản lý chấp nhận', async ({ browser }) => {
    const hr = await asUser(browser, 'hr@donvi.vn')
    const stats = await importAttendance(hr.page, file)
    expect(JSON.stringify(stats)).toMatch(/1/) // có ít nhất một lượt trễ / dòng hợp lệ
    await expect(hr.page.getByText('9999')).toBeVisible() // mã không khớp được liệt kê, không chặn lô

    const [m] = await waitMail(q, lateSubject)
    expect(m, 'mail yêu cầu giải trình').toBeTruthy()
    expect(m!.Snippet).not.toMatch(/\d{12}/) // không lộ số giấy tờ trong mail
    const link = await linkInMail(m!.ID, /\/me\/late\/[0-9a-f-]{36}/)
    expect(await mails(`to:nv10@donvi.vn subject:"${t.vn}"`), 'nv10 vào 07:31 (trong ân hạn) không bị trễ').toHaveLength(0)

    // Nhân viên chưa đăng nhập bấm link trên điện thoại → đăng nhập → về đúng trang giải trình
    const ctx = await browser.newContext(mobile)
    const emp = await ctx.newPage()
    await emp.goto(link)
    await expect(emp).toHaveURL(/\/login\?callbackUrl=/)
    await emp.waitForLoadState('networkidle')
    await login(emp, 'nv05@donvi.vn', undefined, /\/me\/late\//)
    await emp.getByLabel('Giao thông/sự cố').check()
    await emp.fill('#ex-content', 'Kẹt xe')
    await emp.getByRole('button', { name: 'Gửi giải trình' }).click()
    await expect(emp.locator('#ex-content-error')).toContainText('tối thiểu 10 ký tự')
    await explainLate(emp, null, 'Kẹt xe kéo dài trên cầu Sài Gòn do tai nạn giao thông.')
    expect(await noHorizontalOverflow(emp)).toBe(true)

    const mg = await asUser(browser, 'manager@donvi.vn')
    const lateId = link.split('/').pop()!
    await acceptLate(mg.page, lateId)

    const [r] = await waitMail(q, resultSubject)
    expect(r, 'mail kết quả giải trình').toBeTruthy()
    await emp.reload()
    await expect(emp.getByText('Được chấp nhận').first()).toBeVisible()
    expect([...hr.errors, ...mg.errors]).toEqual([])
    await Promise.all([hr.context.close(), mg.context.close(), ctx.close()])
  })

  test('nhập lại cùng file không tạo lượt trễ hay mail mới', async ({ browser }) => {
    const before = { late: (await mails(q, lateSubject)).length, result: (await mails(q, resultSubject)).length, all: (await mails(`subject:"${t.vn}"`)).length }
    expect(before.late).toBe(1)
    const hr = await asUser(browser, 'hr@donvi.vn')
    await importAttendance(hr.page, file)
    await sleep(10_000) // chờ worker gửi outbox (nếu có)
    expect((await mails(q, lateSubject)).length).toBe(before.late)
    expect((await mails(q, resultSubject)).length).toBe(before.result)
    expect((await mails(`subject:"${t.vn}"`)).length).toBe(before.all)
    await hr.context.close()
  })
})
