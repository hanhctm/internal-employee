import { expect, test } from '@playwright/test'
import { asUser, lateIncidents, mails, sleep, todayVN, waitMail } from './helpers'
import { rejectLate } from './pages/inbox'
import { explainLate } from './pages/late'

/**
 * Tech Stack 10.2 — luồng 3: 3 lượt không chấp nhận trong tháng → mail cảnh báo mức 1 gửi đúng 1 lần.
 * Dữ liệu seed: nv15 có 3 lượt trễ PENDING trong tháng hiện tại, người duyệt = manager2.
 */
const WARN1 = /Cảnh báo đi trễ mức 1/

test('3 lượt không chấp nhận → cảnh báo mức 1 đúng một lần', async ({ browser }) => {
  const t = todayVN()
  const lates = (await lateIncidents('nv15@donvi.vn', t.ym)).filter((l) => l.status === 'PENDING')
  expect(lates).toHaveLength(3)
  const subject = `to:nv15@donvi.vn subject:"${t.monthVN}"`
  expect(await mails(subject, WARN1)).toHaveLength(0)

  const emp = await asUser(browser, 'nv15@donvi.vn')
  for (const l of lates) await explainLate(emp.page, l.id, `Giải trình ngày ${l.day}: xe buýt bị hủy chuyến buổi sáng.`)

  const mg = await asUser(browser, 'manager2@donvi.vn')
  for (const [i, l] of lates.entries()) {
    await rejectLate(mg.page, l.id, 'Lý do không thuộc trường hợp được chấp nhận theo quy định.')
    if (i < 2) {
      await sleep(3000)
      expect(await mails(subject, WARN1), `chưa đủ ngưỡng sau lượt thứ ${i + 1}`).toHaveLength(0)
    }
  }
  const sent = await waitMail(subject, WARN1)
  expect(sent).toHaveLength(1)
  expect(sent[0]!.Cc?.map((c) => c.Address) ?? []).toContain('manager2@donvi.vn')

  // Trang Cảnh báo của quản lý hiện nhân viên ở mức 1
  await mg.page.goto(`/team/warnings?month=${t.ym}`)
  await expect(mg.page.locator('tbody tr', { hasText: 'Cao Văn Minh' })).toContainText('Mức 1')

  await sleep(10_000)
  expect(await mails(subject, WARN1), 'không gửi lặp').toHaveLength(1)
  expect([...emp.errors, ...mg.errors]).toEqual([])
  await Promise.all([emp.context.close(), mg.context.close()])
})
