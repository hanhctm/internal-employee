# QA Phase 11 — Rà soát và kiểm thử trước triển khai

Ngày kiểm thử: 18/12/2026 (môi trường dev: Next.js dev server + worker + PostgreSQL 17 + Mailpit; đo hiệu năng trên bản build production).
Tài liệu đối chiếu: App Flow 10, Design System 1 + 13, PRD 9, Tech Stack 10, Backend Schema 5.

## 1. Kết quả tổng hợp

| Hạng mục | Lệnh / cách kiểm tra | Kết quả |
|---|---|---|
| Unit test quy tắc nghiệp vụ | `npm test` | 13 file, 74 test — xanh |
| Test tích hợp service + CSDL (mỗi dòng Backend Schema 5) | `npm run test:int` | 7 file, 74 test — xanh |
| E2E 8 luồng Tech Stack 10.2 + phân quyền + axe + tràn ngang | `npm run test:e2e -- --trace off` | 22 test — xanh (7,5 phút) |
| Kiểu + lint | `npm run typecheck`, `npm run lint` | sạch |
| Build production | `npm run build` | thành công |
| axe (wcag2a/2aa/21a/21aa) mức serious/critical | `tests/e2e/08-a11y-layout.spec.ts` — 66 lượt quét trang, 5 vai trò | 0 lỗi |
| Tràn ngang EMPLOYEE 360px / HR, MANAGER, LEADER, ADMIN 1280px | cùng spec trên | 0 trang tràn |
| Mục tiêu hiệu năng PRD 9 (seed 2.000 người × 12 tháng) | `scripts/perf-*.ts` | đạt toàn bộ (mục 5) |

**Không còn lỗi mở.** Mọi lỗi tìm được đã sửa và có test giữ (mục 3).

## 2. Bộ E2E (`tests/e2e`)

| File | Luồng (Tech Stack 10.2) | Kiểm tra chính |
|---|---|---|
| `01-auth.spec.ts` | 8 — đăng nhập, đăng xuất, đặt lại mật khẩu, khóa sau 5 lần sai | callbackUrl; email không tồn tại cùng thông điệp; link đặt lại chỉ dùng 1 lần; lần thứ 6 nhập đúng vẫn bị “Tài khoản tạm khóa 15 phút” |
| `02-late-import.spec.ts` | 1, 2 — nhập file → mail → giải trình → duyệt → mail kết quả; nhập lại không có mail mới | mã CC lạ được liệt kê không chặn lô; trong ân hạn không trễ; link mail → đăng nhập → đúng trang (360px); lỗi < 10 ký tự; nhập lại: số mail không đổi |
| `03-warning.spec.ts` | 3 — 3 lượt không chấp nhận → cảnh báo mức 1 đúng 1 lần | chưa gửi sau lượt 1, 2; đúng 1 mail sau lượt 3, CC quản lý; không gửi lặp sau 10 giây; trang Cảnh báo hiện “Mức 1” |
| `04-makeup.spec.ts` | 4 — công bù kèm file kế hoạch → duyệt → nhập chấm công ngày bù → “Đã bù” | “còn thiếu 8 phút” + nút Gửi khóa; file trong drawer duyệt; sau nhập: đăng ký COMPLETED, lượt trễ “Đã bù”, mail “đã bù đủ” |
| `05-rating.spec.ts` | 5 — áp gợi ý, sửa 1 người sang C có lý do → HR chốt → nhân viên thấy | C bắt buộc nhận xét + nút Nộp khóa; HR chốt (kể cả khi bộ phận khác chưa nộp, có lý do); nhân viên thấy loại C + nhận xét; mail kết quả |
| `06-cccd.spec.ts` | 6 — sửa CCCD → HR duyệt → lịch sử | lỗi 12 chữ số; ảnh minh chứng; số mới không lộ trong URL; lịch sử và tab Giấy tờ chỉ hiện số đã che; mail kết quả |
| `07-permissions.spec.ts` | 7 + Backend Schema 5 ở mức trang/API | ma trận 35 trang × 5 vai trò + 3 API; MANAGER 403 ngoài đơn vị, bản ghi không tồn tại không lộ; HR không có party.view không thấy trường Đảng; HR có quyền thấy và ghi `party.view`; file theo quyền bản ghi sở hữu |
| `08-a11y-layout.spec.ts` | Plan Phase 11 — tiếp cận + 360/1280px | axe 0 serious/critical; không tràn ngang; bàn phím: “Bỏ qua đến nội dung chính” → main, mở drawer bằng Enter, đóng bằng Esc |

Điều kiện chạy: CSDL vừa `npm run db:reset` (seed `--test`), web + worker đang chạy, Mailpit ở :8025. `global-setup.ts` kiểm tra `/api/health`, Mailpit, dữ liệu seed còn nguyên và chờ hàng đợi mail sau seed gửi hết (worker giới hạn 30 mail/phút) rồi mới chạy. Luồng 1 cần hôm nay là ngày làm việc; luồng 4 cần sau 05:35 (buổi bù 05:00–05:30 hôm nay) — test tự bỏ qua nếu không thỏa.

## 3. Lỗi tìm được và cách sửa

| # | Nơi phát hiện | Lỗi | Cách sửa | Trạng thái |
|---|---|---|---|---|
| 1 | E2E luồng 8 | Đăng nhập sai → React 19 reset form, **email bị xóa**, người dùng phải gõ lại | `loginAction` trả lại email đã nhập (không trả mật khẩu), ô email dùng `defaultValue`; tương tự trang Quên mật khẩu khi lỗi kiểm tra | Đã sửa |
| 2 | axe | Thông báo lỗi (`Alert` tone danger) dùng `role="status"` → trình đọc màn hình không báo ngay | `role="alert"` cho tone danger, `status` cho các tone khác | Đã sửa |
| 3 | axe `label-content-name-mismatch` (mọi trang) | Nút tìm kiếm có `aria-label` khác chữ hiển thị; nút menu tài khoản có chữ viết tắt avatar không nằm trong tên | Bỏ `aria-label` nút tìm kiếm (tên = “Tìm nhân viên…”, thêm `aria-keyshortcuts`); chữ viết tắt avatar vẽ bằng CSS (trang trí) | Đã sửa |
| 4 | axe `aria-hidden-focus` (dashboard) | Biểu đồ Recharts 3 có lớp bàn phím (`tabindex=0`) nằm trong vùng `aria-hidden` | `accessibilityLayer={false}`; số liệu đọc qua “Xem bảng số liệu” | Đã sửa |
| 5 | axe `label` (critical) | Ô chọn file nhập nhân viên không có nhãn; ô “Chụp ảnh” trên mobile không có nhãn | Thêm prop `label` cho `FileDropzone`; ô chụp ảnh `aria-label="Chụp ảnh"` | Đã sửa |
| 6 | axe `scrollable-region-focusable` (360px) | Bảng cuộn ngang không dùng được bằng bàn phím | Khung bảng `tabIndex=0` + viền focus | Đã sửa |
| 7 | axe `definition-list` | `<dl>` trong danh sách công bù chứa phần tử không phải `dt/dd` | Đưa “Gửi lúc …” ra ngoài `dl` | Đã sửa |
| 8 | axe `link-in-text-block` | Link “Danh mục › Danh hiệu” trong đoạn văn chỉ phân biệt bằng màu | Gạch chân thường trực | Đã sửa |
| 9 | Rà bàn phím | Không có link bỏ qua menu | “Bỏ qua đến nội dung chính” (hiện khi focus), `main` nhận focus | Đã sửa |
| 10 | Đối chiếu App Flow 10.2 | Thông điệp trùng CCCD khác văn bản quy định | “Số CCCD đã thuộc về một hồ sơ khác. Liên hệ phòng Nhân sự.” (cả form và nhập Excel) | Đã sửa |
| 11 | Đối chiếu App Flow 10.2 | Bảng xếp loại thiếu bộ đếm “n dòng cần nhận xét” | Thêm bộ đếm màu đỏ cạnh nút Nộp | Đã sửa |
| 12 | Đối chiếu App Flow 10.3 | Văn bản trạng thái rỗng khác quy định: Cảnh báo, tìm nhân viên, gợi ý thi đua | “Không có nhân viên bị cảnh báo trong tháng.”, “Không tìm thấy nhân viên phù hợp.”, “Chưa đủ dữ liệu xếp loại cho đợt này.”, “Chưa cấu hình tiêu chí cho danh hiệu này.” | Đã sửa |
| 13 | Test tích hợp | `admin.int.test` phụ thuộc thứ tự file (chuyến 188 đã được `trips.int.test` nộp báo cáo) | Test tự đưa chuyến 188 về trạng thái seed trong `beforeAll` | Đã sửa |
| 14 | Rà bảo mật | CSP thiếu `base-uri`, `object-src` | Thêm `base-uri 'self'; object-src 'none'` | Đã sửa |

## 4. Rà soát

### 4.1 App Flow 10.2 (lỗi trong trang) và 10.3 (trạng thái rỗng)
Đã đối chiếu từng dòng với mã nguồn và giao diện (các thông điệp được E2E kiểm tra trực tiếp ghi trong ngoặc):
- File vượt dung lượng / sai định dạng: kiểm tra ở client và server theo loại file (“File vượt quá N MB.”, “Chỉ chấp nhận PDF, DOCX, XLSX.”).
- File chấm công thiếu cột/sai ngày: chặn ở bước xem trước; mã CC không khớp: không chặn, liệt kê + “Gán mã cho nhân viên” (E2E luồng 1); lô lỗi: trạng thái Lỗi + “Chạy lại”.
- Trùng CCCD: sửa văn bản (lỗi #10). Giải trình sau hạn: form khóa + biểu ngữ “Đã quá hạn giải trình lúc …”.
- Công bù: “còn thiếu N phút” + nút Gửi khóa (E2E luồng 4); buổi trùng ca: “Khung giờ này trùng ca làm việc thường.”.
- Xếp loại: viền đỏ ô nhận xét, nút Nộp khóa, bộ đếm dòng (lỗi #11, E2E luồng 5); kỳ đã chốt: không có ô sửa + “Kỳ đã chốt …”.
- Hai người cùng duyệt: “Yêu cầu này đã được xử lý bởi …” (test tích hợp). Phiên hết hạn: `/login?callbackUrl=…` (E2E) + toast; nội dung giải trình đang gõ giữ trong sessionStorage. Mail lỗi: chỉ ADMIN thấy ở Nhật ký mail, thông báo trong app vẫn tạo.
- Trạng thái rỗng 10.3: đủ 10 trang, bảng giữ tiêu đề cột + một dòng chữ xám (lỗi #12).

### 4.2 Bảo mật
- **Server Action**: 15 file `src/server/actions/*` — mọi action đi qua `runAction` (gọi `getActor()` + kiểm tra vai trò) hoặc tự gọi `getActor()`; ngoại lệ có chủ đích: `loginAction`, `forgotPasswordAction`, `resetPasswordAction` (trang công khai). Quyền theo bản ghi kiểm tra trong service (test tích hợp mỗi dòng Backend Schema 5 + E2E `07-permissions`).
- **Log**: chỉ `logError/logInfo` (thời điểm, phạm vi, stack lỗi, id kỹ thuật); không ghi nội dung form, CCCD, số thẻ Đảng, mật khẩu, token. Worker ghi số lượng (punch, lượt trễ, mail), không ghi dữ liệu cá nhân.
- **URL**: không có CCCD/số thẻ/token trong query (E2E luồng 6 kiểm tra); token đặt lại mật khẩu/kích hoạt ở path một lần, hết hạn 30 phút. Tìm kiếm theo tên trong query chỉ với vai trò có quyền xem danh sách.
- **Toast / mail**: không chứa số giấy tờ (E2E kiểm tra snippet mail không có dãy 12 chữ số); mail kết quả đề nghị thay đổi chỉ nêu nhóm thông tin.
- **Header** (`next.config.ts`): CSP (`default-src 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, `base-uri 'self'`, `object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`. HSTS đặt ở Nginx (Phase 12). `'unsafe-inline'` cho script vẫn cần cho Next.js App Router khi không dùng nonce — ghi nhận, chấp nhận trong mạng nội bộ.
- Đăng nhập: khóa 15 phút sau 5 lần sai (E2E), giới hạn tần suất 429; thông điệp quên mật khẩu không lộ tài khoản tồn tại (E2E).

### 4.3 Tiếp cận
axe 0 serious/critical trên 66 lượt quét (công khai, EMPLOYEE 360px, HR, MANAGER, LEADER, ADMIN 1280px). Điều hướng bàn phím: link bỏ qua, focus ring, radiogroup xếp loại dùng A/B/C + ↑↓ (Phase 8), drawer mở bằng Enter/đóng bằng Esc, bảng cuộn ngang focus được. Biểu đồ có bảng số liệu thay thế.

## 5. Hiệu năng (PRD 9)

Seed đo tải: `npx tsx scripts/perf-attendance-import.ts 2000` (đơn vị PERF 2.000 người + nhập 1 tháng qua job thật) rồi `npx tsx scripts/perf-seed.ts` (11 tháng lịch sử) → **2.030 nhân viên, ~536.000 ngày công 12 tháng, ~32.000 lượt trễ, 24.000 xếp loại đã chốt**. Đo trang bằng `PERF_BASE_URL=http://localhost:3100 npx tsx scripts/perf-pages.ts` trên `next build && next start` (cùng máy với PostgreSQL; 1 lần làm nóng + trung vị 3 lần).

| Mục tiêu PRD 9 | Đo được | Kết quả |
|---|---|---|
| Nhập 1 tháng chấm công 2.000 người (~44.000 dòng) < 2 phút | 23,3 s (88.000 punch, 60.000 ngày công, 3.741 lượt trễ, 3.741 mail xếp hàng) | Đạt |
| Danh sách 2.000 nhân viên phân trang < 1 s | `/employees` 129 ms; trang 40: 135 ms; tìm kiếm: 117 ms | Đạt |
| Trang tải < 2 s | Tổng quan HR 183 ms; Bảng công nhóm (2.030 người) 1.008 ms; Bảng xếp loại kỳ (2.030 dòng) 833 ms; Gợi ý thi đua 1.022 ms; các trang khác 76–135 ms | Đạt |
| Mail giải trình gửi trong 10 phút sau khi nhập | Hàng đợi gửi 30 mail/phút (cấu hình được): lô hằng ngày tới 300 lượt trễ gửi xong trong 10 phút; lô dồn 1 tháng 3.741 mail cần ~2 giờ | Đạt với nhập hằng ngày; nhập dồn cả tháng sẽ chậm hơn — ghi vào runbook (tăng `EMAIL_RATE_PER_MINUTE` nếu SMTP cho phép) |

Xuất Excel danh sách nhân sự 2.030 dòng: 444 ms.

## 6. Việc không làm trong Phase 11
- Không thêm tính năng mới (theo handoff prompt).
- Chưa định dạng lại toàn bộ mã bằng Prettier (179 file lệch kiểu, không ảnh hưởng chức năng; ESLint sạch).
- Kiểm thử thủ công trên Safari iOS / Chrome Android thật: cần thiết bị — chuyển sang thí điểm Phase 12 (E2E đã chạy Chromium giả lập 360px, chạm).
