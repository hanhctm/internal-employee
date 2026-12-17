/** 15 mẫu email bắt buộc (Tech Stack 8.2). Tiêu đề & đoạn intro mặc định — ADMIN sửa được trong email_templates. */
export type TemplateCode =
  | 'account-activation'
  | 'password-reset'
  | 'late-explanation-request'
  | 'late-explanation-reminder'
  | 'late-explanation-submitted'
  | 'late-explanation-decision'
  | 'late-warning'
  | 'makeup-request-submitted'
  | 'makeup-request-decision'
  | 'rating-period-open'
  | 'rating-reminder'
  | 'rating-published'
  | 'profile-change-decision'
  | 'trip-report-due'
  | 'daily-hr-digest'

export type TemplateDef = { code: TemplateCode; name: string; subject: string; intro: string; button: string; variables: string[]; sample: Record<string, string> }

const common = { ho_ten: 'Nguyễn Văn An', link: 'https://nhansu.donvi.vn/dashboard' }

export const EMAIL_TEMPLATES: TemplateDef[] = [
  {
    code: 'account-activation',
    name: 'Kích hoạt tài khoản',
    subject: '[Nhân sự] Kích hoạt tài khoản của bạn',
    intro: 'Chào {{ho_ten}}, tài khoản của bạn trên hệ thống Nhân sự nội bộ đã được tạo. Bấm nút bên dưới để đặt mật khẩu và kích hoạt. Liên kết có hiệu lực đến {{han}}.',
    button: 'Kích hoạt tài khoản',
    variables: ['ho_ten', 'email', 'han', 'link'],
    sample: { ...common, email: 'an.nv@donvi.vn', han: '24/12/2026' },
  },
  {
    code: 'password-reset',
    name: 'Đặt lại mật khẩu',
    subject: '[Nhân sự] Đặt lại mật khẩu',
    intro: 'Chào {{ho_ten}}, bạn vừa yêu cầu đặt lại mật khẩu. Liên kết có hiệu lực 30 phút và chỉ dùng được một lần. Nếu không phải bạn yêu cầu, hãy bỏ qua mail này.',
    button: 'Đặt mật khẩu mới',
    variables: ['ho_ten', 'link'],
    sample: common,
  },
  {
    code: 'late-explanation-request',
    name: 'Yêu cầu giải trình đi trễ',
    subject: '[Nhân sự] Giải trình đi trễ ngày {{ngay}}',
    intro: 'Chào {{ho_ten}}, ngày {{ngay}} bạn chấm công vào lúc {{gio_vao}}, trễ {{so_phut}} phút so với ca {{gio_ca}}. Đây là lượt thứ {{lan_thu}} trong tháng. Hạn giải trình: {{han_giai_trinh}}.',
    button: 'Giải trình ngay',
    variables: ['ho_ten', 'ngay', 'gio_vao', 'gio_ca', 'so_phut', 'lan_thu', 'han_giai_trinh', 'link'],
    sample: { ...common, ngay: 'Thứ 6, 18/12/2026', gio_vao: '07:42', gio_ca: '07:30', so_phut: '12', lan_thu: '2', han_giai_trinh: '10:15 Thứ 3, 22/12/2026' },
  },
  {
    code: 'late-explanation-reminder',
    name: 'Nhắc giải trình',
    subject: '[Nhân sự] Nhắc giải trình đi trễ ngày {{ngay}}',
    intro: 'Chào {{ho_ten}}, bạn chưa gửi giải trình cho lượt đi trễ ngày {{ngay}} ({{so_phut}} phút). Hạn giải trình: {{han_giai_trinh}}. Sau thời hạn này, lượt trễ được ghi nhận “Không giải trình”.',
    button: 'Giải trình ngay',
    variables: ['ho_ten', 'ngay', 'so_phut', 'han_giai_trinh', 'link'],
    sample: { ...common, ngay: 'Thứ 6, 18/12/2026', so_phut: '12', han_giai_trinh: '10:15 Thứ 3, 22/12/2026' },
  },
  {
    code: 'late-explanation-submitted',
    name: 'Nhân viên gửi giải trình',
    subject: '[Nhân sự] {{nhan_vien}} gửi giải trình đi trễ ngày {{ngay}}',
    intro: 'Chào {{ho_ten}}, {{nhan_vien}} đã gửi giải trình cho lượt đi trễ ngày {{ngay}} ({{so_phut}} phút). Lý do: {{ly_do}}.',
    button: 'Xem và duyệt',
    variables: ['ho_ten', 'nhan_vien', 'ngay', 'so_phut', 'ly_do', 'link'],
    sample: { ...common, nhan_vien: 'Trần Thị Bình', ngay: 'Thứ 6, 18/12/2026', so_phut: '12', ly_do: 'Giao thông/sự cố' },
  },
  {
    code: 'late-explanation-decision',
    name: 'Kết quả duyệt giải trình',
    subject: '[Nhân sự] Kết quả giải trình đi trễ ngày {{ngay}}',
    intro: 'Chào {{ho_ten}}, giải trình đi trễ ngày {{ngay}} của bạn đã được {{ket_qua}}. {{ghi_chu}}',
    button: 'Xem chi tiết',
    variables: ['ho_ten', 'ngay', 'ket_qua', 'ghi_chu', 'link'],
    sample: { ...common, ngay: 'Thứ 6, 18/12/2026', ket_qua: 'chấp nhận', ghi_chu: '' },
  },
  {
    code: 'late-warning',
    name: 'Cảnh báo đi trễ',
    subject: '[Nhân sự] Cảnh báo đi trễ mức {{muc}} — tháng {{thang}}',
    intro: 'Chào {{ho_ten}}, {{nhan_vien}} đã có {{so_luot}} lượt trễ tính ngưỡng (tổng {{tong_phut}} phút) trong tháng {{thang}}. {{noi_dung_muc}}',
    button: 'Xem bảng công',
    variables: ['ho_ten', 'nhan_vien', 'muc', 'thang', 'so_luot', 'tong_phut', 'noi_dung_muc', 'link'],
    sample: { ...common, nhan_vien: 'Nguyễn Văn An', muc: '1', thang: '12/2026', so_luot: '3', tong_phut: '45', noi_dung_muc: 'Từ lượt thứ 5, xếp loại tháng có thể bị ảnh hưởng.' },
  },
  {
    code: 'makeup-request-submitted',
    name: 'Nhân viên đăng ký công bù',
    subject: '[Nhân sự] {{nhan_vien}} đăng ký công bù',
    intro: 'Chào {{ho_ten}}, {{nhan_vien}} đăng ký làm bù {{so_phut}} phút với {{so_buoi}} buổi, bắt đầu {{ngay}}.',
    button: 'Xem và duyệt',
    variables: ['ho_ten', 'nhan_vien', 'so_phut', 'so_buoi', 'ngay', 'link'],
    sample: { ...common, nhan_vien: 'Trần Thị Bình', so_phut: '60', so_buoi: '1', ngay: 'Thứ 7, 19/12/2026' },
  },
  {
    code: 'makeup-request-decision',
    name: 'Kết quả công bù',
    subject: '[Nhân sự] Đăng ký công bù: {{ket_qua}}',
    intro: 'Chào {{ho_ten}}, đăng ký công bù của bạn: {{ket_qua}}. {{ghi_chu}}',
    button: 'Xem đăng ký',
    variables: ['ho_ten', 'ket_qua', 'ghi_chu', 'link'],
    sample: { ...common, ket_qua: 'Đã duyệt', ghi_chu: '' },
  },
  {
    code: 'rating-period-open',
    name: 'Mở kỳ xếp loại',
    subject: '[Nhân sự] Xếp loại tháng {{thang}} — hạn {{han}}',
    intro: 'Chào {{ho_ten}}, kỳ xếp loại tháng {{thang}} đã mở. Bạn cần xếp loại {{so_nguoi}} người trước {{han}}. Hệ thống đã điền sẵn gợi ý từ dữ liệu công.',
    button: 'Xếp loại ngay',
    variables: ['ho_ten', 'thang', 'so_nguoi', 'han', 'link'],
    sample: { ...common, thang: '11/2026', so_nguoi: '18', han: '05/12/2026' },
  },
  {
    code: 'rating-reminder',
    name: 'Nhắc nộp xếp loại',
    subject: '[Nhân sự] Nhắc nộp xếp loại tháng {{thang}} — hạn {{han}}',
    intro: 'Chào {{ho_ten}}, bạn còn {{con_lai}} người chưa xếp loại hoặc chưa nộp xếp loại tháng {{thang}}. Hạn nộp: {{han}}.',
    button: 'Xếp loại ngay',
    variables: ['ho_ten', 'thang', 'con_lai', 'han', 'link'],
    sample: { ...common, thang: '11/2026', con_lai: '4', han: '05/12/2026' },
  },
  {
    code: 'rating-published',
    name: 'Kết quả xếp loại tháng',
    subject: '[Nhân sự] Kết quả xếp loại tháng {{thang}}',
    intro: 'Chào {{ho_ten}}, kết quả xếp loại tháng {{thang}} của bạn đã được chốt. Bấm nút bên dưới để xem kết quả và nhận xét.',
    button: 'Xem kết quả',
    variables: ['ho_ten', 'thang', 'link'],
    sample: { ...common, thang: '11/2026' },
  },
  {
    code: 'profile-change-decision',
    name: 'Kết quả duyệt thay đổi hồ sơ',
    subject: '[Nhân sự] Kết quả đề nghị thay đổi {{nhom}}',
    intro: 'Chào {{ho_ten}}, đề nghị thay đổi {{nhom}} của bạn đã được {{ket_qua}}. {{ghi_chu}}',
    button: 'Xem hồ sơ',
    variables: ['ho_ten', 'nhom', 'ket_qua', 'ghi_chu', 'link'],
    sample: { ...common, nhom: 'CCCD', ket_qua: 'duyệt', ghi_chu: '' },
  },
  {
    code: 'trip-report-due',
    name: 'Hạn nộp báo cáo công tác',
    subject: '[Nhân sự] Nộp báo cáo chuyến công tác {{so_quyet_dinh}} — hạn {{han}}',
    intro: 'Chào {{ho_ten}}, chuyến công tác {{so_quyet_dinh}} ({{quoc_gia}}) đã kết thúc. {{noi_dung}} Hạn nộp báo cáo: {{han}}.',
    button: 'Nộp báo cáo',
    variables: ['ho_ten', 'so_quyet_dinh', 'quoc_gia', 'noi_dung', 'han', 'link'],
    sample: { ...common, so_quyet_dinh: '125/QĐ-TCT', quoc_gia: 'Nhật Bản', noi_dung: 'Vui lòng nộp báo cáo kết quả chuyến đi.', han: '02/01/2027' },
  },
  {
    code: 'daily-hr-digest',
    name: 'Tổng hợp hằng ngày cho HR',
    subject: '[Nhân sự] Việc cần chú ý ngày {{ngay}}',
    intro: 'Chào {{ho_ten}}, hôm nay có {{tong}} mục cần chú ý: {{tom_tat}}.',
    button: 'Mở trang tổng quan',
    variables: ['ho_ten', 'ngay', 'tong', 'tom_tat', 'chi_tiet', 'link'],
    sample: { ...common, ngay: '18/12/2026', tong: '5', tom_tat: '2 yêu cầu thay đổi hồ sơ chờ duyệt, 3 CCCD sắp hết hạn', chi_tiet: 'Yêu cầu thay đổi hồ sơ chờ duyệt|2\nCCCD sắp hết hạn|3' },
  },
]

export const TEMPLATE_BY_CODE = new Map(EMAIL_TEMPLATES.map((t) => [t.code, t]))

export function fillVars(text: string, data: Record<string, unknown>): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => (data[k] == null ? '' : String(data[k])))
}
