/**
 * Seed CSDL (Backend Schema mục 10).
 *   npm run db:seed        → danh mục, ca mặc định, rule_sets, 15 mẫu email, tài khoản ADMIN từ biến môi trường
 *   npm run db:seed:test   → thêm cây 3 đơn vị, 30 nhân viên đủ vai trò, 1 tháng chấm công mẫu
 * Chạy lại an toàn: dữ liệu danh mục được upsert, dữ liệu test bỏ qua nếu đã có.
 */
import { db } from '../src/server/db'
import { createLogin } from './seed-lib'
import { defaultRuleSet } from '../src/server/rules/rule-set'
import { EMAIL_TEMPLATES } from '../src/server/email/catalog'
import { COUNTRIES } from './seed-data/countries'
import { seedTestData } from './seed-test'
import { dbDate, dbTime } from '../src/lib/time'

const isTest = process.argv.includes('--test')

async function seedCatalogs() {
  const unions = [
    { code: 'DOAN', name: 'Đoàn Thanh niên', maxAgeYears: 30, sortOrder: 1 },
    { code: 'HOIPN', name: 'Hội Phụ nữ', genderRestriction: 'FEMALE' as const, sortOrder: 2 },
    { code: 'DANG', name: 'Đảng Cộng sản Việt Nam', isParty: true, sortOrder: 3 },
    { code: 'CONGDOAN', name: 'Công đoàn', sortOrder: 4 },
  ]
  for (const u of unions) await db.unionOrganization.upsert({ where: { code: u.code }, update: {}, create: u })

  const ldtt = await db.awardType.upsert({
    where: { code: 'LDTT' },
    update: {},
    create: {
      code: 'LDTT',
      name: 'Lao động tiên tiến',
      cycle: 'YEAR',
      eligibilityRule: { window: 'YEAR', requireAllMonthsRated: true, maxCountC: 0 },
      sortOrder: 1,
    },
  })
  await db.awardType.upsert({
    where: { code: 'CSTD' },
    update: {},
    create: {
      code: 'CSTD',
      name: 'Chiến sĩ thi đua cơ sở',
      cycle: 'YEAR',
      requiresAwardTypeId: ldtt.id,
      eligibilityRule: { window: 'YEAR', requireAllMonthsRated: true, maxCountC: 0 },
      sortOrder: 2,
    },
  })
  await db.awardType.upsert({
    where: { code: 'GD_TANCANG' },
    update: {},
    create: { code: 'GD_TANCANG', name: 'Gia đình Tân Cảng', cycle: 'YEAR', target: 'FAMILY', sortOrder: 3 },
  })
  await db.awardType.upsert({
    where: { code: 'KT_6T' },
    update: {},
    create: {
      code: 'KT_6T',
      name: 'Khen thưởng 6 tháng',
      cycle: 'HALF_YEAR',
      eligibilityRule: { window: 'HALF_YEAR_1', requireAllMonthsRated: true, maxCountC: 0, minCountA: 6 },
      sortOrder: 4,
    },
  })

  const reasons = [
    { code: 'SICK', name: 'Ốm đau' },
    { code: 'FAMILY', name: 'Việc gia đình' },
    { code: 'TRAFFIC', name: 'Giao thông/sự cố' },
    { code: 'ASSIGNED_OUTSIDE', name: 'Làm việc bên ngoài theo phân công' },
    { code: 'FORGOT_PUNCH', name: 'Quên chấm công', requiresActualTime: true },
    { code: 'OTHER', name: 'Khác' },
  ]
  for (const [i, r] of reasons.entries())
    await db.lateReason.upsert({ where: { code: r.code }, update: {}, create: { ...r, sortOrder: i + 1 } })

  await db.country.createMany({ data: COUNTRIES.map(([code, nameVi]) => ({ code, nameVi })), skipDuplicates: true })

  for (const t of EMAIL_TEMPLATES)
    await db.emailTemplate.upsert({ where: { code: t.code }, update: {}, create: { code: t.code, subject: t.subject, intro: t.intro } })
}

async function seedDefaultShiftAndRules(adminUserId: string): Promise<string> {
  let shift = await db.shift.findFirst({ where: { name: 'Ca hành chính' } })
  shift ??= await db.shift.create({
    data: {
      name: 'Ca hành chính',
      startTime: dbTime('07:30'),
      endTime: dbTime('16:30'),
      breakStart: dbTime('12:00'),
      breakEnd: dbTime('13:00'),
      weekdays: [1, 2, 3, 4, 5],
      graceMinutes: 5,
    },
  })
  const existing = await db.ruleSet.findFirst()
  if (!existing) {
    await db.ruleSet.create({
      data: { effectiveFrom: dbDate('2026-01-01'), config: defaultRuleSet(shift.id), createdBy: adminUserId },
    })
  }
  return shift.id
}

async function seedAdmin(): Promise<string> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.SEED_ADMIN_PASSWORD
  if (!email || !password) {
    const existing = await db.userRole.findFirst({ where: { role: 'ADMIN' } })
    if (existing) return existing.userId
    throw new Error('Thiếu SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD để tạo tài khoản ADMIN đầu tiên.')
  }
  if (password.length < 10) throw new Error('SEED_ADMIN_PASSWORD phải có ít nhất 10 ký tự.')
  const id = await createLogin({ email, name: 'Quản trị hệ thống', password, roles: ['ADMIN'], mustChangePassword: true })
  console.info(`✓ Tài khoản ADMIN: ${email} (bắt buộc đổi mật khẩu lần đầu)`)
  return id
}

async function main() {
  await seedCatalogs()
  const adminUserId = await seedAdmin()
  const shiftId = await seedDefaultShiftAndRules(adminUserId)
  console.info('✓ Danh mục, ca mặc định, quy tắc, 15 mẫu email')
  if (isTest) await seedTestData(shiftId)
}

main()
  .then(async () => {
    await db.$disconnect()
    // Hàng đợi pg-boss (gửi mail) mở kết nối riêng — thoát hẳn sau khi seed xong
    process.exit(0)
  })
  .catch(async (e) => {
    console.error(e)
    await db.$disconnect()
    process.exit(1)
  })
