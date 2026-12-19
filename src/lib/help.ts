import type { Role } from '@/lib/constants'
import type { RuleSet } from '@/server/rules/rule-set'

/** Hướng dẫn sử dụng ngắn — 1 trang cho mỗi vai trò (PRD 8.3). Số liệu lấy từ quy tắc đang áp dụng. */
export type HelpSection = { title: string; href?: string; steps: string[] }
export type HelpGuide = { role: Role; intro: string; sections: HelpSection[] }

export function helpGuides(r: RuleSet): HelpGuide[] {
  const [w1, w2, w3] = r.warningLevels
  const pct = Math.round(r.rating.maxShareA * 100)
  return [
    {
      role: 'EMPLOYEE',
      intro: 'Dành cho mọi nhân viên. Dùng được trên điện thoại.',
      sections: [
        {
          title: 'Lần đầu đăng nhập',
          steps: [
            'Mở link trong mail kích hoạt, đặt mật khẩu (ít nhất 8 ký tự).',
            'Kiểm tra hồ sơ: số điện thoại, CCCD, địa chỉ, thân nhân. Chỗ nào sai bấm “Đề nghị thay đổi” — phòng Nhân sự duyệt rồi hồ sơ mới cập nhật.',
            'Quên mật khẩu: ở trang đăng nhập bấm “Quên mật khẩu?”. Sai mật khẩu 5 lần tài khoản bị khóa 15 phút.',
          ],
        },
        {
          title: 'Khi nhận mail “đi trễ”',
          href: '/me/attendance',
          steps: [
            `Bấm nút trong mail (hoặc vào Chấm công của tôi), chọn lý do, ghi nội dung rồi bấm “Gửi giải trình”. Hạn: ${r.explanationDeadlineWorkingDays} ngày làm việc; quá hạn lượt trễ bị tính là không giải trình.`,
            'Quản lý trực tiếp chấp nhận hoặc không chấp nhận; bạn nhận thông báo kết quả.',
            'Thay vì giải trình, có thể “Đăng ký làm bù thay vì giải trình”.',
            `Lượt trễ không được chấp nhận hoặc quá hạn được tính vào ngưỡng cảnh báo: ${w1?.minCounted ?? 3} lượt trong tháng là mức 1.`,
          ],
        },
        {
          title: 'Đăng ký công bù',
          href: '/me/makeup',
          steps: [
            `Công bù → “Đăng ký công bù”: chọn lượt trễ cần bù, thêm buổi làm bù (trong ${r.makeup.withinDays} ngày), đính kèm file kế hoạch công việc (bắt buộc, tối đa ${r.makeup.maxFileMb} MB).`,
            'Tổng thời gian bù phải bằng hoặc lớn hơn số phút trễ. Đến buổi bù nhớ chấm công vào/ra; hệ thống tự đối chiếu.',
            'Bù đủ giờ → lượt trễ chuyển “Đã làm bù” và không còn tính vào ngưỡng.',
          ],
        },
        {
          title: 'Công tác nước ngoài',
          href: '/me/trips',
          steps: [`Sau chuyến đi vào Công tác của tôi → “Nộp báo cáo” trong ${r.trips.reportDueDays} ngày kể từ ngày về.`],
        },
        {
          title: 'Xem kết quả',
          href: '/dashboard',
          steps: ['Trang Tổng quan cho biết việc cần làm, xếp loại tháng gần nhất (sau khi phòng Nhân sự chốt kỳ) và số lượt trễ trong tháng.'],
        },
      ],
    },
    {
      role: 'MANAGER',
      intro: 'Dành cho trưởng đơn vị / quản lý trực tiếp. Chỉ thấy nhân viên trong đơn vị mình phụ trách.',
      sections: [
        {
          title: 'Cần xử lý',
          href: '/inbox',
          steps: [
            'Mọi giải trình đi trễ và đăng ký công bù chờ bạn duyệt nằm ở “Cần xử lý” (số đếm trên menu). Mail cũng có nút dẫn thẳng tới đây.',
            'Giải trình: “Chấp nhận” hoặc “Không chấp nhận” (bắt buộc ghi lý do). Có thể chọn nhiều dòng để duyệt hàng loạt.',
            'Công bù: “Duyệt”, “Yêu cầu bổ sung” hoặc “Từ chối”.',
          ],
        },
        {
          title: 'Theo dõi đơn vị',
          href: '/team/attendance',
          steps: [
            'Chấm công đơn vị: bảng công theo tháng của từng người.',
            `Cảnh báo đi trễ: mức 1 từ ${w1?.minCounted ?? 3} lượt tính ngưỡng/tháng (mail cho nhân viên, CC bạn); mức 2 từ ${w2?.minCounted ?? 5} lượt${w2?.orMinTotalMinutes ? ` hoặc ${w2.orMinTotalMinutes} phút` : ''} (báo phòng Nhân sự); mức 3 khi ở mức 2 ${w3?.consecutiveMonthsAtLevel2 ?? 2} tháng liền (báo Lãnh đạo).`,
          ],
        },
        {
          title: 'Xếp loại tháng',
          href: '/ratings',
          steps: [
            `Đầu tháng hệ thống mở kỳ xếp loại tháng trước; hạn nộp ngày ${r.rating.dueDayOfMonth}.`,
            'Chọn A / B / C cho từng người (phím tắt A, B, C; ↑ ↓ chuyển dòng). Kết quả tự lưu. Rê chuột vào “Gợi ý” để xem lý do.',
            '“Áp gợi ý cho các dòng chưa xếp” để điền nhanh. Loại C hoặc xếp khác gợi ý bắt buộc ghi nhận xét.',
            `Tỷ lệ loại A nên không quá ${pct}% đơn vị (có cảnh báo). Xong bấm “Nộp xếp loại”; trước khi phòng Nhân sự chốt kỳ vẫn sửa và “Nộp lại xếp loại” được.`,
          ],
        },
        {
          title: 'Tìm nhân viên',
          steps: ['Ô tìm kiếm trên cùng (Ctrl+K): tìm theo tên không dấu, mã NV hoặc số điện thoại.'],
        },
      ],
    },
    {
      role: 'HR',
      intro: 'Dành cho phòng Nhân sự / Tổ chức.',
      sections: [
        {
          title: 'Hồ sơ nhân viên',
          href: '/employees',
          steps: [
            'Nhân viên → “Nhập từ Excel”: “Tải file mẫu”, điền, tải lên, xem lỗi theo từng dòng trước khi ghi. Có thể tạo tài khoản và gửi mail kích hoạt cùng lúc.',
            'Duyệt đề nghị thay đổi hồ sơ của nhân viên ở “Cần xử lý” (so sánh cũ / mới).',
            'Nhân viên nghỉ: mở hồ sơ → “Cho nghỉ việc” (tài khoản bị khóa, không xóa dữ liệu).',
          ],
        },
        {
          title: 'Chấm công hằng tuần',
          href: '/attendance/imports',
          steps: [
            'Nhập chấm công → “Nhập file chấm công”: chọn file xuất từ máy chấm công, kiểm tra ánh xạ cột (lưu lại cho lần sau), xem trước rồi nhập. Nhập lại cùng file không tạo trùng.',
            'Mã chấm công chưa khớp: gán cho nhân viên ngay trên trang kết quả.',
            'Nhập nghỉ có phép / công tác trước khi nhập chấm công để không phát sinh mail trễ sai. Nhập sau thì lượt trễ của ngày đó tự hủy.',
            'Lượt đi trễ: xem toàn đơn vị; “Chuyển người duyệt” khi quản lý vắng.',
          ],
        },
        {
          title: 'Chốt xếp loại tháng',
          href: '/ratings',
          steps: [
            'Theo dõi bộ phận đã nộp / chưa nộp; “Nhắc bộ phận chưa nộp” gửi mail nhắc.',
            '“Chốt kỳ” khi đủ; hoặc “Chốt dù còn thiếu” (ghi lý do — dòng chưa xếp nhận kết quả gợi ý). Sau khi chốt nhân viên nhận mail kết quả; xuất Excel để nộp cấp trên.',
            '“Mở lại kỳ” nếu cần sửa; thao tác được ghi nhật ký.',
          ],
        },
        {
          title: 'Đoàn thể, công tác, khen thưởng',
          steps: [
            'Đoàn thể: thêm thành viên hàng loạt hoặc nhập từ Excel; thông tin Đảng viên chỉ hiện với người có quyền xem.',
            'Công tác nước ngoài: tạo chuyến, thêm người đi — hệ thống cảnh báo hộ chiếu sắp hết hạn và trùng lịch.',
            'Khen thưởng: nhập một quyết định cho nhiều người (chọn, dán mã NV hoặc từ Excel); “Gợi ý đủ điều kiện” dựa trên xếp loại đã chốt.',
            'Báo cáo: xuất Excel 8 loại báo cáo; mọi lần xuất được ghi nhật ký.',
          ],
        },
        {
          title: 'Bảo mật dữ liệu cá nhân',
          steps: ['Chỉ xem CCCD đầy đủ khi cần; mỗi lần xem, tải ảnh CCCD hay xuất file đều được ghi nhật ký kiểm toán. Không gửi file xuất qua kênh ngoài đơn vị.'],
        },
      ],
    },
    {
      role: 'LEADER',
      intro: 'Dành cho Ban Lãnh đạo.',
      sections: [
        {
          title: 'Tổng quan',
          href: '/dashboard',
          steps: [
            'Sĩ số, người đang ở nước ngoài hôm nay, tỷ lệ A/B/C của kỳ chốt gần nhất, cảnh báo đi trễ mức 2–3, cơ cấu đoàn thể. Mỗi biểu đồ có “Xem bảng số liệu”.',
          ],
        },
        {
          title: 'Xếp loại trưởng bộ phận',
          href: '/ratings',
          steps: ['Lãnh đạo xếp loại các trưởng bộ phận, cách làm như quản lý: chọn A / B / C, ghi nhận xét khi cần, “Nộp xếp loại”.'],
        },
        {
          title: 'Duyệt và báo cáo',
          steps: [
            'Giải trình và công bù của trưởng bộ phận đến “Cần xử lý” của Lãnh đạo.',
            'Báo cáo: xuất Excel danh sách nhân sự, xếp loại, đi trễ, công tác, khen thưởng.',
          ],
        },
      ],
    },
    {
      role: 'ADMIN',
      intro: 'Dành cho cán bộ CNTT quản trị hệ thống.',
      sections: [
        {
          title: 'Tài khoản',
          href: '/admin/users',
          steps: [
            'Tạo tài khoản gắn với hồ sơ nhân viên, gán vai trò và quyền (bắt buộc ghi lý do), “Gửi lại kích hoạt”, khóa / mở khóa.',
            'Gửi mail kích hoạt theo đợt, tối đa 300 người mỗi đợt.',
          ],
        },
        {
          title: 'Cấu hình',
          steps: [
            'Đơn vị: cây đơn vị và người quản lý — quyết định ai duyệt giải trình của ai.',
            'Ca làm việc, Ngày lễ, Danh mục, Mẫu email.',
            'Quy tắc: mỗi lần lưu là một phiên bản mới có ngày hiệu lực, không ảnh hưởng tháng đã qua. “Ngày bắt đầu tính đi trễ” chặn mail trễ cho dữ liệu cũ.',
          ],
        },
        {
          title: 'Theo dõi',
          href: '/admin/email-outbox',
          steps: [
            'Nhật ký mail: lọc mail lỗi, “Gửi lại”. Trạng thái hệ thống và worker: /api/health.',
            'Nhật ký kiểm toán: lọc theo người / hành động, xuất CSV.',
            'Sao lưu, khôi phục, cập nhật phiên bản: xem docs/runbook.md.',
          ],
        },
      ],
    },
  ]
}
