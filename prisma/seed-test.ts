/**
 * Dữ liệu test (npm run db:seed:test): cây đơn vị, 30 nhân viên đủ vai trò, 1 tháng chấm công mẫu.
 * Mật khẩu mọi tài khoản test: Matkhau123 (không bắt đổi mật khẩu). KHÔNG chạy trên production.
 */
import { db } from '../src/server/db'
import { encrypt, hmac, last4 } from '../src/server/crypto'
import { defaultRuleSet } from '../src/server/rules/rule-set'
import { addDaysKey, addMonthsKey, dbDate, dbTime, eachDayKey, instantAt, isoWeekday, todayKey } from '../src/lib/time'

/** CCCD hết hạn ở mốc 25/40/60 tuổi; chọn mốc kế tiếp sau hôm nay (60+ thì không hết hạn → +15 năm). */
function nextCccdMilestone(dob: string, today: string): string {
  for (const age of [25, 40, 60]) {
    const d = addMonthsKey(dob, age * 12)
    if (d > today) return d
  }
  return addMonthsKey(today, 15 * 12)
}
import { createLogin } from './seed-lib'

export const TEST_PASSWORD = 'Matkhau123'

type Seat = {
  login: string
  name: string
  gender: 'MALE' | 'FEMALE'
  dob: string
  unit: 'DV' | 'TCLD' | 'CNTT' | 'KT'
  position: string
  roles?: ('HR' | 'LEADER' | 'ADMIN')[]
  manages?: 'DV' | 'TCLD' | 'CNTT' | 'KT'
  pattern?: 'late3' | 'late6' | 'absent1' | 'forgotOut' | 'punctual'
}

const SEATS: Seat[] = [
  { login: 'leader', name: 'Phạm Quốc Hùng', gender: 'MALE', dob: '1972-03-14', unit: 'DV', position: 'Giám đốc', roles: ['LEADER'], manages: 'DV', pattern: 'punctual' },
  { login: 'hr', name: 'Nguyễn Thị Lan Anh', gender: 'FEMALE', dob: '1986-07-22', unit: 'TCLD', position: 'Trưởng phòng Tổ chức – Lao động', roles: ['HR'], manages: 'TCLD', pattern: 'punctual' },
  { login: 'hr2', name: 'Trần Minh Thư', gender: 'FEMALE', dob: '1997-11-02', unit: 'TCLD', position: 'Chuyên viên nhân sự', roles: ['HR'] },
  { login: 'manager', name: 'Lê Hoàng Nam', gender: 'MALE', dob: '1984-01-09', unit: 'CNTT', position: 'Trưởng phòng CNTT', manages: 'CNTT' },
  { login: 'admin', name: 'Võ Thành Đạt', gender: 'MALE', dob: '1992-05-30', unit: 'CNTT', position: 'Kỹ sư hệ thống', roles: ['ADMIN'] },
  { login: 'manager2', name: 'Đặng Văn Toàn', gender: 'MALE', dob: '1980-09-18', unit: 'KT', position: 'Đội trưởng Đội Khai thác', manages: 'KT' },
  { login: 'nv01', name: 'Nguyễn Văn An', gender: 'MALE', dob: '1998-02-11', unit: 'TCLD', position: 'Chuyên viên tiền lương', pattern: 'late3' },
  { login: 'nv02', name: 'Trần Thị Bình', gender: 'FEMALE', dob: '1999-06-25', unit: 'TCLD', position: 'Chuyên viên hành chính', pattern: 'late6' },
  { login: 'nv03', name: 'Lê Văn Cường', gender: 'MALE', dob: '1990-12-03', unit: 'TCLD', position: 'Nhân viên văn thư', pattern: 'absent1' },
  { login: 'nv04', name: 'Phạm Thị Dung', gender: 'FEMALE', dob: '1995-04-17', unit: 'TCLD', position: 'Nhân viên lễ tân', pattern: 'forgotOut' },
  { login: 'nv05', name: 'Hoàng Văn Em', gender: 'MALE', dob: '2000-08-08', unit: 'CNTT', position: 'Lập trình viên' },
  { login: 'nv06', name: 'Vũ Thị Giang', gender: 'FEMALE', dob: '1996-10-21', unit: 'CNTT', position: 'Kiểm thử phần mềm' },
  { login: 'nv07', name: 'Đỗ Minh Hải', gender: 'MALE', dob: '1993-03-29', unit: 'CNTT', position: 'Quản trị mạng' },
  { login: 'nv08', name: 'Bùi Thị Hoa', gender: 'FEMALE', dob: '1997-01-15', unit: 'CNTT', position: 'Phân tích nghiệp vụ', pattern: 'late3' },
  { login: 'nv09', name: 'Ngô Đức Huy', gender: 'MALE', dob: '1991-07-07', unit: 'CNTT', position: 'Lập trình viên' },
  { login: 'nv10', name: 'Dương Thị Hương', gender: 'FEMALE', dob: '2001-12-19', unit: 'CNTT', position: 'Hỗ trợ kỹ thuật' },
  { login: 'nv11', name: 'Lý Văn Khang', gender: 'MALE', dob: '1988-05-05', unit: 'CNTT', position: 'Kỹ sư dữ liệu' },
  { login: 'nv12', name: 'Mai Thị Lệ', gender: 'FEMALE', dob: '1994-09-12', unit: 'CNTT', position: 'Thiết kế giao diện' },
  { login: 'nv13', name: 'Trịnh Văn Long', gender: 'MALE', dob: '1987-02-28', unit: 'KT', position: 'Tổ trưởng khai thác' },
  { login: 'nv14', name: 'Đinh Thị Mai', gender: 'FEMALE', dob: '1998-06-03', unit: 'KT', position: 'Nhân viên điều độ' },
  { login: 'nv15', name: 'Cao Văn Minh', gender: 'MALE', dob: '1992-11-11', unit: 'KT', position: 'Công nhân vận hành', pattern: 'late6' },
  { login: 'nv16', name: 'Tạ Thị Ngọc', gender: 'FEMALE', dob: '1999-03-08', unit: 'KT', position: 'Nhân viên kiểm đếm' },
  { login: 'nv17', name: 'Hồ Văn Phúc', gender: 'MALE', dob: '1985-08-16', unit: 'KT', position: 'Công nhân vận hành' },
  { login: 'nv18', name: 'Lưu Thị Quỳnh', gender: 'FEMALE', dob: '2002-01-27', unit: 'KT', position: 'Nhân viên điều độ' },
  { login: 'nv19', name: 'Châu Văn Sơn', gender: 'MALE', dob: '1990-04-04', unit: 'KT', position: 'Lái xe nâng' },
  { login: 'nv20', name: 'Kiều Thị Tâm', gender: 'FEMALE', dob: '1996-12-24', unit: 'KT', position: 'Nhân viên kiểm đếm' },
  { login: 'nv21', name: 'La Văn Thắng', gender: 'MALE', dob: '1989-10-10', unit: 'KT', position: 'Công nhân vận hành', pattern: 'late3' },
  { login: 'nv22', name: 'Mạc Thị Uyên', gender: 'FEMALE', dob: '2000-05-20', unit: 'KT', position: 'Nhân viên thống kê' },
  { login: 'nv23', name: 'Quách Văn Việt', gender: 'MALE', dob: '1983-07-01', unit: 'KT', position: 'Lái xe nâng' },
  { login: 'nv24', name: 'Âu Thị Xuân', gender: 'FEMALE', dob: '1998-09-09', unit: 'KT', position: 'Nhân viên điều độ' },
]

const UNITS = [
  { code: 'DV', name: 'Ban Giám đốc', parent: null, sortOrder: 0 },
  { code: 'TCLD', name: 'Phòng Tổ chức – Lao động', parent: 'DV', sortOrder: 1 },
  { code: 'CNTT', name: 'Phòng Công nghệ thông tin', parent: 'DV', sortOrder: 2 },
  { code: 'KT', name: 'Đội Khai thác', parent: 'DV', sortOrder: 3 },
] as const

/** PRNG xác định để dữ liệu seed giống nhau mỗi lần chạy. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export async function seedTestData(defaultShiftId: string) {
  if (process.env.NODE_ENV === 'production') throw new Error('Không chạy seed test trên production.')
  if (await db.employee.findUnique({ where: { code: 'NV0001' } })) {
    console.info('• Dữ liệu test đã có — bỏ qua.')
    return
  }

  const today = todayKey()
  const rangeTo = addDaysKey(today, -1)
  const rangeFrom = addDaysKey(today, -30)

  // Cây đơn vị
  const unitId: Record<string, string> = {}
  for (const u of UNITS) {
    const row = await db.orgUnit.create({
      data: { code: u.code, name: u.name, parentId: u.parent ? unitId[u.parent] : null, sortOrder: u.sortOrder },
    })
    unitId[u.code] = row.id
  }

  // Nhân viên + tài khoản
  const emp: Record<string, string> = {}
  for (const [i, s] of SEATS.entries()) {
    const n = i + 1
    const code = `NV${String(n).padStart(4, '0')}`
    const cccd = `0790${s.dob.slice(2, 4)}${String(100000 + n * 7919).slice(-6)}`
    const hire = addMonthsKey('2026-12-01', -(6 + ((n * 7) % 120)))
    const e = await db.employee.create({
      data: {
        code,
        attendanceCode: String(1000 + n),
        fullName: s.name,
        dob: dbDate(s.dob),
        gender: s.gender,
        orgUnitId: unitId[s.unit]!,
        position: s.position,
        phone: `09${String(10000000 + n * 1234567).slice(-8)}`,
        emailWork: `${s.login}@donvi.vn`,
        emergencyContactName: n % 3 === 0 ? 'Người thân' : null,
        emergencyContactPhone: n % 3 === 0 ? `08${String(20000000 + n * 7654321).slice(-8)}` : null,
        hireDate: dbDate(hire),
        // nv23 thiếu mã BHXH, nv24 chưa khai báo CCCD (thử “hồ sơ thiếu”, /welcome)
        socialInsuranceNo: s.login === 'nv23' ? null : `79${String(10000000 + n * 31337).slice(-8)}`,
        healthFacility: 'Bệnh viện Quận 1',
        profileReviewedAt: n % 4 === 0 || s.login === 'nv24' ? null : new Date(),
        identity: s.login === 'nv24' ? undefined : {
          create: {
            cccdEnc: encrypt(cccd),
            cccdHash: hmac(cccd),
            cccdLast4: last4(cccd),
            cccdIssueDate: dbDate('2021-07-01'),
            cccdIssuePlace: 'Cục Cảnh sát quản lý hành chính về trật tự xã hội',
            // nv10: CCCD sắp hết hạn để thử cảnh báo
            cccdExpiryDate: s.login === 'nv10' ? dbDate(addDaysKey(today, 40)) : dbDate(nextCccdMilestone(s.dob, today)),
            permanentAddressLine: `${10 + n} Nguyễn Văn Cừ`,
            permanentWard: 'Phường Chợ Quán',
            permanentProvince: 'Thành phố Hồ Chí Minh',
          },
        },
      },
    })
    emp[s.login] = e.id
    await createLogin({
      email: `${s.login}@donvi.vn`,
      name: s.name,
      password: TEST_PASSWORD,
      employeeId: e.id,
      roles: s.roles ?? [],
      mustChangePassword: false,
    })
  }
  for (const s of SEATS)
    if (s.manages) await db.orgUnit.update({ where: { id: unitId[s.manages] }, data: { managerEmployeeId: emp[s.login] } })

  // Quyền bổ sung
  const adminUser = await db.user.findUniqueOrThrow({ where: { email: 'admin@donvi.vn' } })
  const hrUser = await db.user.findUniqueOrThrow({ where: { email: 'hr@donvi.vn' } })
  const nv05User = await db.user.findUniqueOrThrow({ where: { email: 'nv05@donvi.vn' } })
  const orgs = Object.fromEntries((await db.unionOrganization.findMany()).map((o) => [o.code, o.id]))
  await db.userPermission.createMany({
    data: [
      { userId: hrUser.id, permission: 'PII_VIEW', grantedBy: adminUser.id, reason: 'Phụ trách hồ sơ nhân sự (seed)' },
      { userId: hrUser.id, permission: 'PARTY_VIEW', grantedBy: adminUser.id, reason: 'Phụ trách công tác Đảng (seed)' },
      { userId: nv05User.id, permission: 'UNION_OFFICER', organizationId: orgs.DOAN, grantedBy: adminUser.id, reason: 'Bí thư chi đoàn (seed)' },
    ],
  })

  // Đoàn thể
  for (const s of SEATS) {
    const eid = emp[s.login]!
    const age = Number(today.slice(0, 4)) - Number(s.dob.slice(0, 4))
    await db.membership.create({ data: { employeeId: eid, organizationId: orgs.CONGDOAN!, joinedOn: dbDate('2020-01-15') } })
    if (age < 30)
      await db.membership.create({
        data: { employeeId: eid, organizationId: orgs.DOAN!, joinedOn: dbDate('2016-03-26'), cellName: `Chi đoàn ${s.unit}`, positionTitle: s.login === 'nv05' ? 'Bí thư' : null },
      })
    if (s.gender === 'FEMALE' && s.login !== 'hr2')
      await db.membership.create({ data: { employeeId: eid, organizationId: orgs.HOIPN!, joinedOn: dbDate('2019-03-08') } })
    if (['leader', 'hr', 'manager', 'manager2', 'nv13'].includes(s.login)) {
      const m = await db.membership.create({
        data: { employeeId: eid, organizationId: orgs.DANG!, joinedOn: dbDate('2012-05-19'), cellName: 'Chi bộ Đơn vị' },
      })
      await db.partyMemberDetail.create({
        data: { membershipId: m.id, admittedOn: dbDate('2012-05-19'), officialOn: dbDate('2013-05-19'), cardNoEnc: encrypt(`ĐV-${s.login.toUpperCase()}-0001`) },
      })
    }
  }

  // Người phụ thuộc mẫu
  await db.dependent.createMany({
    data: [
      { employeeId: emp.nv01!, fullName: 'Nguyễn Gia Bảo', relation: 'Con', dob: dbDate('2022-04-01'), gender: 'MALE', isInsured: true, healthInsuranceNo: 'TE1797922000001' },
      { employeeId: emp.manager!, fullName: 'Lê Thị Hạnh', relation: 'Vợ', dob: dbDate('1986-02-14'), gender: 'FEMALE' },
    ],
  })

  // Hộ chiếu: manager còn hạn dài, nv13 còn 5 tháng (để thử cảnh báo)
  for (const [login, months] of [['manager', 60], ['nv13', 5]] as const) {
    const no = `C${String(1234567 + months)}`
    await db.passport.create({
      data: {
        employeeId: emp[login]!,
        numberEnc: encrypt(no),
        numberLast4: last4(no),
        type: 'ORDINARY',
        issuedOn: dbDate('2022-01-10'),
        expiresOn: dbDate(addMonthsKey(today, months)),
      },
    })
  }

  // Ca riêng cho Đội Khai thác (thử ưu tiên ca theo đơn vị)
  const ktShift = await db.shift.create({
    data: {
      name: 'Ca khai thác',
      startTime: dbTime('06:30'),
      endTime: dbTime('15:30'),
      breakStart: dbTime('11:00'),
      breakEnd: dbTime('12:00'),
      weekdays: [1, 2, 3, 4, 5, 6],
      graceMinutes: 5,
    },
  })
  await db.shiftAssignment.create({ data: { shiftId: ktShift.id, orgUnitId: unitId.KT, effectiveFrom: dbDate('2026-01-01') } })

  // Quy tắc: bắt đầu theo dõi đi trễ từ đầu khoảng dữ liệu mẫu, người duyệt cao nhất = Giám đốc
  const rs = await db.ruleSet.findFirstOrThrow({ orderBy: { effectiveFrom: 'asc' } })
  await db.ruleSet.update({
    where: { id: rs.id },
    data: { config: { ...defaultRuleSet(defaultShiftId, emp.leader!), lateTrackingStartDate: rangeFrom } },
  })

  // Nghỉ phép mẫu
  const hrEmployeeUser = hrUser.id
  const workdays = eachDayKey(rangeFrom, rangeTo).filter((d) => isoWeekday(d) <= 5)
  const leaveDay = workdays[Math.floor(workdays.length / 2)]!
  await db.leave.createMany({
    data: [
      { employeeId: emp.nv06!, fromDate: dbDate(leaveDay), toDate: dbDate(addDaysKey(leaveDay, 1)), part: 'FULL', leaveType: 'Phép năm', createdBy: hrEmployeeUser },
      { employeeId: emp.nv07!, fromDate: dbDate(workdays[3]!), toDate: dbDate(workdays[3]!), part: 'AM', leaveType: 'Phép năm', createdBy: hrEmployeeUser },
    ],
  })

  // Chấm công mẫu
  const imp = await db.attendanceImport.create({
    data: { dateFrom: dbDate(rangeFrom), dateTo: dbDate(rangeTo), status: 'QUEUED', createdBy: adminUser.id },
  })
  const punches: { employeeId: string; punchedAt: Date; importId: string }[] = []
  for (const [i, s] of SEATS.entries()) {
    const rand = rng(i + 17)
    const isKT = s.unit === 'KT'
    const start = isKT ? 6 * 60 + 30 : 7 * 60 + 30
    const end = isKT ? 15 * 60 + 30 : 16 * 60 + 30
    const days = eachDayKey(rangeFrom, rangeTo).filter((d) => isoWeekday(d) <= (isKT ? 6 : 5))
    const lateCount = s.pattern === 'late3' ? 3 : s.pattern === 'late6' ? 6 : 0
    const lateDays = new Set<string>()
    if (lateCount) for (let k = 0; k < lateCount; k++) lateDays.add(days[Math.min(days.length - 1, 2 + k * 3)]!)
    for (const [k, d] of days.entries()) {
      if (s.login === 'nv06' && (d === leaveDay || d === addDaysKey(leaveDay, 1))) continue
      if (s.pattern === 'absent1' && k === 5) continue
      let inMin: number
      if (s.login === 'nv07' && d === workdays[3]) inMin = 12 * 60 + 50
      else if (lateDays.has(d)) inMin = start + 6 + Math.floor(rand() * 35)
      else if (!s.pattern && rand() < 0.04) inMin = start + 6 + Math.floor(rand() * 20)
      else inMin = start - 5 - Math.floor(rand() * 30)
      const sec = Math.floor(rand() * 60)
      punches.push({ employeeId: emp[s.login]!, punchedAt: new Date(instantAt(d, inMin).getTime() + sec * 1000), importId: imp.id })
      if (s.pattern === 'forgotOut' && k === 7) continue
      const outMin = end + Math.floor(rand() * 75)
      punches.push({ employeeId: emp[s.login]!, punchedAt: instantAt(d, outMin), importId: imp.id })
    }
  }
  await db.attendancePunch.createMany({ data: punches, skipDuplicates: true })
  await db.attendanceImport.update({
    where: { id: imp.id },
    data: { stats: { rows: punches.length, employees: SEATS.length, inserted: punches.length } },
  })

  // Xử lý lô như job process-attendance-import: tính ngày công, tạo lượt trễ, xếp hàng mail giải trình
  const { processAttendanceImport } = await import('../src/server/services/attendance-import')
  const stats = await processAttendanceImport(imp.id)

  // Vài lượt trễ ở các trạng thái khác nhau để thử hộp việc / bảng công
  const explain = async (login: string, take: number, opts: { decide?: 'ACCEPTED' | 'REJECTED'; expire?: boolean } = {}) => {
    const rows = await db.lateIncident.findMany({ where: { employeeId: emp[login]!, status: 'PENDING' }, orderBy: { workDate: 'asc' }, take })
    for (const r of rows) {
      if (opts.expire) {
        await db.lateIncident.updateMany({ where: { id: r.id }, data: { status: 'EXPIRED', explanationDueAt: instantAt(addDaysKey(today, -1), 9 * 60) } })
        continue
      }
      const approverUser = await db.user.findFirst({ where: { employeeId: r.approverEmployeeId } })
      await db.lateExplanation.create({
        data: { lateIncidentId: r.id, reasonCode: 'TRAFFIC', content: 'Kẹt xe trên đường Điện Biên Phủ do tai nạn giao thông.', ...(opts.decide ? { decision: opts.decide, decidedBy: approverUser?.id ?? null, decidedAt: new Date(), decisionNote: opts.decide === 'REJECTED' ? 'Lý do chưa thuyết phục.' : null } : {}) },
      })
      await db.lateIncident.updateMany({ where: { id: r.id }, data: { status: opts.decide ?? 'SUBMITTED' } })
    }
  }
  await explain('nv08', 2)
  await explain('nv08', 1, { decide: 'ACCEPTED' })
  await explain('nv02', 1)
  await explain('nv02', 1, { decide: 'REJECTED' })
  await explain('nv02', 1, { expire: true })
  // nv15: 3 lượt không giải trình → cảnh báo mức 1 (thử /team/warnings, mail late-warning)
  await explain('nv15', 3, { expire: true })
  const { evaluateWarnings } = await import('../src/server/services/warnings')
  for (const id of Object.values(emp)) for (const ym of new Set([rangeFrom.slice(0, 7), rangeTo.slice(0, 7)])) await evaluateWarnings(id, ym)

  // nv21: một đăng ký công bù chờ manager2 duyệt (thử hộp việc → Công bù)
  {
    const { loadActor } = await import('../src/server/actor')
    const storage = await import('../src/server/storage')
    const { createMakeupRequest } = await import('../src/server/services/makeup')
    const u = await db.user.findFirstOrThrow({ where: { employeeId: emp.nv21 } })
    const late = await db.lateIncident.findFirst({ where: { employeeId: emp.nv21!, status: 'PENDING' }, orderBy: { workDate: 'desc' } })
    if (late) {
      const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
      const fileId = crypto.randomUUID()
      const key = `makeup-plan/${today.slice(0, 4)}/${today.slice(5, 7)}/${fileId}.pdf`
      await storage.put(key, pdf)
      await db.file.create({ data: { id: fileId, storageKey: key, originalName: 'ke-hoach-lam-bu.pdf', mimeType: 'application/pdf', sizeBytes: pdf.length, sha256: '0'.repeat(64), category: 'makeup-plan', uploadedBy: u.id } })
      // Đội Khai thác làm cả Thứ 7 → bù vào Chủ nhật
      let sun = addDaysKey(today, 1)
      while (isoWeekday(sun) !== 7) sun = addDaysKey(sun, 1)
      const actor = (await loadActor(u.id))!
      await createMakeupRequest(actor, {
        lateIds: [late.id],
        extras: [],
        sessions: [{ date: sun, start: '08:00', end: '10:00' }],
        workDescription: 'Sắp xếp lại kho bãi khu B và cập nhật sổ theo dõi xe nâng.',
        planFileId: fileId,
      })
    }
  }

  const { loadActor: loadActorFn } = await import('../src/server/actor')
  const hrActor = (await loadActorFn((await db.user.findFirstOrThrow({ where: { email: 'hr@donvi.vn' } })).id))!
  const login = new Map(Object.entries(emp).map(([l, id]) => [id, l]))

  // Lịch sử xếp loại đã chốt (01/2025 → 3 tháng trước) — dữ liệu cho gợi ý thi đua; ghi thẳng, không gửi mail
  {
    const { approverResolver } = await import('../src/server/services/attendance-engine')
    const { getRules } = await import('../src/server/services/rules')
    const approverOf = await approverResolver(await getRules())
    const emps = await db.employee.findMany({ where: { status: 'ACTIVE' }, select: { id: true, orgUnitId: true, hireDate: true, orgUnit: { select: { path: true } } } })
    // Biến thể: nv03 có tháng C (03/2026), nv04 chỉ 3 tháng A trong 6 tháng đầu 2026, nv06 có tháng C (07/2025)
    const variant: Record<string, Record<string, { grade: 'B' | 'C'; comment: string }>> = {
      nv03: { '2026-03': { grade: 'C', comment: 'Vi phạm nội quy an toàn lao động, đã lập biên bản.' } },
      nv04: Object.fromEntries(['2026-02', '2026-04', '2026-05'].map((m) => [m, { grade: 'B' as const, comment: 'Chưa hoàn thành chỉ tiêu công việc tháng.' }])),
      nv06: { '2025-07': { grade: 'C', comment: 'Nghỉ không phép 2 ngày.' } },
    }
    const reasons = { lateCounted: 0, absentDays: 0, warningLevel: 0, workDays: 0, rules: [], text: 'Vì sao gợi ý A: không có lượt trễ tính ngưỡng hay ngày vắng.' }
    const lastYm = addMonthsKey(today, -3).slice(0, 7)
    for (let ym = '2025-01'; ym <= lastYm; ym = addMonthsKey(`${ym}-01`, 1).slice(0, 7)) {
      const end = addDaysKey(addMonthsKey(`${ym}-01`, 1), -1)
      const due = `${addMonthsKey(`${ym}-01`, 1).slice(0, 7)}-05`
      const p = await db.ratingPeriod.create({ data: { month: dbDate(`${ym}-01`), dueOn: dbDate(due) } })
      const rows = emps.flatMap((e) => {
        if (e.hireDate > dbDate(end)) return []
        const rater = approverOf(e.id, e.orgUnit.path)
        if (!rater || rater === e.id) return []
        const v = variant[login.get(e.id) ?? '']?.[ym]
        return [{ periodId: p.id, employeeId: e.id, orgUnitId: e.orgUnitId, raterEmployeeId: rater, suggestedGrade: 'A' as const, suggestionReasons: reasons, grade: v?.grade ?? ('A' as const), comment: v?.comment ?? null, ratedAt: instantAt(due as never, 600) }]
      })
      await db.monthlyRating.createMany({ data: rows })
      await db.ratingPeriod.update({ where: { id: p.id }, data: { status: 'CLOSED', closedAt: instantAt(due as never, 960), closedBy: hrActor.userId } })
    }
  }

  // Khen thưởng: LĐTT 2025 (3 người), KT 6 tháng đầu 2026 (nv01), Gia đình Tân Cảng 2025 (nv05, nhập tay)
  {
    const types = new Map((await db.awardType.findMany()).map((t) => [t.code, t.id]))
    const mk = (code: string, logins: string[], year: number, half: number | null, decisionNo: string, decisionDate: string, amount: number) =>
      db.award.createMany({ data: logins.map((l) => ({ employeeId: emp[l]!, awardTypeId: types.get(code)!, periodYear: year, periodHalf: half, decisionNo, decisionDate: dbDate(decisionDate), awardLevel: 'Cấp cơ sở', amount, createdBy: hrActor.userId })) })
    await mk('LDTT', ['nv01', 'nv02', 'manager'], 2025, null, '18/QĐ-TCT', '2026-01-20', 1_500_000)
    await mk('KT_6T', ['nv01'], 2026, 1, '412/QĐ-TCT', '2026-07-15', 1_000_000)
    await mk('GD_TANCANG', ['nv05'], 2025, null, '19/QĐ-TCT', '2026-01-20', 500_000)
  }

  // Công tác nước ngoài: 1 chuyến đang đi (qua service — ngày công tác thành TRIP), 1 đã về quá hạn báo cáo,
  // 1 sắp đi, 1 đã báo cáo năm trước
  {
    const { createTrip } = await import('../src/server/services/trips')
    await createTrip(hrActor, {
      decisionNo: '215/QĐ-TCT',
      decisionDate: addDaysKey(today, -15),
      purpose: 'Khảo sát mô hình cảng thông minh và trao đổi kinh nghiệm khai thác container.',
      hostOrganization: 'Tập đoàn cảng Yokohama',
      cities: 'Yokohama, Busan',
      countries: ['JP', 'KR'],
      departOn: addDaysKey(today, -3),
      returnOn: addDaysKey(today, 4),
      fundingSource: 'Kinh phí đào tạo năm',
      estimatedCost: 185_000_000,
      members: [
        { employeeId: emp.manager!, isLeader: true },
        { employeeId: emp.nv02!, isLeader: false },
      ],
    })
    const trip = async (d: { no: string; purpose: string; countries: string[]; depart: string; ret: string; status: 'RETURNED' | 'PLANNED' | 'REPORTED'; members: [string, boolean, boolean][] }) =>
      db.overseasTrip.create({
        data: {
          decisionNo: d.no,
          decisionDate: dbDate(addDaysKey(d.depart as never, -20)),
          purpose: d.purpose,
          departOn: dbDate(d.depart),
          returnOn: dbDate(d.ret),
          status: d.status,
          createdBy: hrActor.userId,
          countries: { create: d.countries.map((countryCode) => ({ countryCode })) },
          members: { create: d.members.map(([l, isLeader, reported]) => ({ employeeId: emp[l]!, isLeader, ...(reported ? { reportSubmittedAt: instantAt(d.ret as never, 600), reportSummary: 'Đã hoàn thành nội dung làm việc theo kế hoạch.' } : {}) })) },
        },
      })
    await trip({ no: '188/QĐ-TCT', purpose: 'Hội nghị logistics khu vực ASEAN.', countries: ['TH'], depart: addDaysKey(today, -40), ret: addDaysKey(today, -25), status: 'RETURNED', members: [['hr2', true, false], ['nv05', false, false]] })
    await trip({ no: '240/QĐ-TCT', purpose: 'Đào tạo vận hành phần mềm quản lý bãi.', countries: ['SG'], depart: addDaysKey(today, 20), ret: addDaysKey(today, 27), status: 'PLANNED', members: [['nv03', true, false]] })
    await trip({ no: '96/QĐ-TCT', purpose: 'Đàm phán hợp tác tuyến vận tải.', countries: ['CN'], depart: '2025-09-10', ret: '2025-09-15', status: 'REPORTED', members: [['leader', true, true], ['manager', false, true]] })
  }

  // Xếp loại: kỳ 10/2026 đã chốt (lịch sử hồ sơ), kỳ 11/2026 đang mở (thử bảng xếp loại)
  {
    const { loadActor } = await import('../src/server/actor')
    const { openRatingPeriod, closePeriod } = await import('../src/server/services/ratings')
    const prev2 = addMonthsKey(today, -2).slice(0, 7)
    const prev1 = addMonthsKey(today, -1).slice(0, 7)
    await openRatingPeriod(prev2)
    const old = await db.ratingPeriod.findFirstOrThrow({ where: { month: dbDate(`${prev2}-01`) } })
    await db.monthlyRating.updateMany({ where: { periodId: old.id, employeeId: emp.nv01 }, data: { grade: 'B', comment: 'Hoàn thành nhiệm vụ, cần chủ động hơn trong phối hợp.', ratedAt: new Date() } })
    const hrUser = await db.user.findFirstOrThrow({ where: { email: 'hr@donvi.vn' } })
    await closePeriod((await loadActor(hrUser.id))!, { month: prev2, force: true, note: 'Dữ liệu mẫu: chốt kỳ cũ theo gợi ý.' })
    await openRatingPeriod(prev1)
  }

  console.info(`✓ Dữ liệu test: ${UNITS.length} đơn vị, ${SEATS.length} nhân viên, ${punches.length} lượt chấm công (${rangeFrom} → ${rangeTo}), ${stats.newLateIncidents} lượt trễ, ${stats.emailsQueued} mail giải trình`)
  console.info(`  Tài khoản: leader / hr / hr2 / manager / manager2 / admin / nv01…nv24 @donvi.vn — mật khẩu ${TEST_PASSWORD}`)
}
