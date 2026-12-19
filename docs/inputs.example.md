# Thông tin đầu vào từ đơn vị (Plan Phase 0.3 · PRD 12.2)

Tài liệu này ghi các thông tin cần đơn vị cung cấp và **giá trị giả định** đang dùng trong phần mềm khi chưa có câu trả lời.
Mọi giá trị nghiệp vụ đều sửa được sau khi cài đặt tại **Quản trị › Quy tắc** (lưu thành phiên bản mới có ngày hiệu lực), **Ca làm việc**, **Ngày lễ**, **Danh mục**.

> Bản mẫu này được commit. Sao chép thành `docs/inputs.md` (đã nằm trong `.gitignore`, không commit) rồi điền thông tin thật của đơn vị.
> Không ghi mật khẩu, khóa bí mật hay dữ liệu cá nhân vào file này. Mật khẩu SMTP và các khóa nằm trong `.env.production` trên máy chủ (quyền 600) — xem `docs/runbook.md` mục 2–3.

## 1. Cần đơn vị cung cấp

| # | Thông tin | Dùng cho | Trạng thái |
|---|---|---|---|
| 1 | SMTP: host, cổng, bảo mật (TLS/STARTTLS), tài khoản gửi, địa chỉ gửi; với Microsoft 365: xác nhận tài khoản được phép SMTP AUTH | `SMTP_*` trong `.env.production` | ☐ Chưa có |
| 2 | 1–2 file xuất thật từ máy chấm công (đã xóa tên nếu cần), đặt vào `docs/samples/` | Kiểm tra ánh xạ cột khi nhập chấm công; Plan Phase 6 checklist “nhập file mẫu thật” | ☐ Chưa có — đang thử bằng file giả lập định dạng Mã CC / Ngày / Giờ |
| 3 | File Excel hồ sơ nhân viên đang dùng (cấu trúc cột) | Đối chiếu với file mẫu `/employees/import` trước khi chuyển đổi | ☐ Chưa có |
| 4 | File theo dõi đoàn thể, khen thưởng, sổ phép đang dùng | Chuyển đổi bằng `/unions/import`, `/awards/new?mode=import`, `/attendance/leaves/import` | ☐ Chưa có |
| 5 | Cây đơn vị và người quản lý từng đơn vị | Quản trị › Đơn vị — quyết định người duyệt giải trình | ☐ Chưa có |
| 6 | Tên miền nội bộ, chứng chỉ TLS, máy chủ | `docs/runbook.md` mục 2 | ☐ Chưa có |
| 7 | Có dùng SSO Microsoft Entra ID không | `MICROSOFT_*` (tùy chọn, chỉ khớp email đã có) | ☐ Chưa có |
| 8 | Biểu mẫu báo cáo nộp cấp trên (FR-8.3, P1) | Xuất Excel theo mẫu | ☐ Chưa có — đang dùng mẫu mặc định |

## 2. Giá trị giả định đang dùng (PRD 12.2)

| Hạng mục | Giả định | Sửa ở đâu |
|---|---|---|
| Quy mô | 300–2.000 nhân viên (đã đo tải với 2.000 — `docs/qa-phase11.md`) | — |
| Ca mặc định | 07:30–16:30, nghỉ trưa 12:00–13:00, Thứ 2–Thứ 6, ân hạn 5 phút (07:35:59 không trễ, 07:36:00 trễ 6 phút) | Quản trị › Ca làm việc |
| Làm Thứ 7 / ca kíp | Không | Ca làm việc + gán theo đơn vị/cá nhân |
| Hạn giải trình | 2 ngày làm việc, nhắc sau 1 ngày; người duyệt = quản lý trực tiếp | Quy tắc |
| Ngưỡng cảnh báo | Mức 1: 3 lượt tính ngưỡng/tháng · Mức 2: 5 lượt hoặc 120 phút · Mức 3: mức 2 hai tháng liên tiếp | Quy tắc |
| Xếp loại | Mặc định A; ≥ 3 lượt trễ → tối đa B; vắng ≥ 1 ngày hoặc ≥ 5 lượt trễ hoặc cảnh báo ≥ mức 2 → C; tỷ lệ A ≤ 30%; hạn nộp ngày 5, nhắc ngày 3 và 5 | Quy tắc |
| Công bù | Trong 30 ngày, file kế hoạch ≤ 10 MB, quản lý trực tiếp duyệt | Quy tắc |
| Công tác nước ngoài | Báo cáo trong 15 ngày sau khi về; hộ chiếu phải còn hạn ≥ 6 tháng tính từ ngày về | Quy tắc |
| CCCD | Cảnh báo trước 60 ngày khi sắp hết hạn | Quy tắc |
| Mail | 30 mail/phút | Quy tắc › Tốc độ gửi mail tối đa; trần cứng `EMAIL_RATE_PER_MINUTE` trong `.env.production` theo giới hạn máy chủ mail |
| Ngày bắt đầu tính đi trễ | 01/02/2027 — lượt trễ trước ngày này không tạo mail | Quy tắc — đặt bằng ngày bắt đầu thí điểm |
| Tiêu chí khen thưởng | KT 6 tháng, LĐTT, CSTĐ theo dữ liệu xếp loại (`docs/decisions.md`); Gia đình Tân Cảng chỉ nhập tay | Danh mục › Danh hiệu |
