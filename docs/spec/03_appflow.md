# Internal Employee — App Flow
| Internal Employee (IE) |
| App Flow Document |
| Bản đồ màn hình, điều hướng, hành trình theo vai trò, trạng thái rỗng và lỗi |
| Version 1.0 | Tháng 12/2026 | Audience: Claude Code |

| Quyết định | Lựa chọn |
| Điều hướng | Sidebar trái trên desktop; trên điện thoại sidebar thành drawer mở bằng nút menu. Một shell cho mọi vai trò, mục ẩn theo quyền. |
| Route mặc định | / → /dashboard nếu đã đăng nhập, ngược lại /login. Không có trang giới thiệu công khai. |
| Sau đăng nhập | Về callbackUrl nếu đến từ link trong mail; ngược lại /dashboard (nội dung theo vai trò cao nhất). |
| Lần đăng nhập đầu | Bắt buộc đổi mật khẩu → trang “Kiểm tra hồ sơ của bạn” → dashboard. |
| Khu cá nhân | Mọi trang của chính mình nằm dưới /me/*; màn hình quản lý người khác nằm ngoài /me. |
| Hộp việc | /inbox gộp mọi việc chờ mình duyệt (giải trình, công bù, thay đổi hồ sơ). Duyệt trong drawer bên phải, không rời danh sách. |
| Hồ sơ nhân viên | Một trang, các tab: Thông tin · Giấy tờ & địa chỉ · Thân nhân · Đoàn thể · Công tác · Thành tích · Xếp loại · Chấm công · Lịch sử. |
| Xếp loại | Bảng nhập nhanh: mỗi dòng 1 người, chọn A/B/C bằng nút bấm, cột gợi ý và dữ liệu công bên cạnh. |
| Trạng thái rỗng | Bảng giữ tiêu đề cột + một dòng chữ xám ngắn nói rõ vì sao trống. Không hình minh họa. |
| Breadcrumb | Trên mọi trang cấp 2 trở lên. |
| Tìm kiếm | Ô tìm nhân viên trên top bar (Ctrl+K) cho MANAGER, HR, LEADER; theo tên, mã NV, SDT. |
| Thiết bị | Luồng của EMPLOYEE (giải trình, công bù, hồ sơ) thiết kế mobile-first; màn HR/ADMIN tối ưu cho màn hình ≥ 1280px. |

## 1. Site map
Mọi route của ứng dụng. Ký hiệu: EMP = EMPLOYEE, MGR = MANAGER, HR, LDR = LEADER, ADM = ADMIN, ALL = mọi người đã đăng nhập. “(phạm vi)” = chỉ dữ liệu trong đơn vị mình quản lý.
| Route | Màn hình | Quyền |
| /login | Đăng nhập | Công khai |
| /forgot-password | Quên mật khẩu | Công khai |
| /reset-password/[token] | Đặt lại mật khẩu | Công khai (token) |
| /activate/[token] | Kích hoạt tài khoản, đặt mật khẩu lần đầu | Công khai (token) |
| /welcome | Kiểm tra hồ sơ lần đầu | ALL (lần đầu) |
| /dashboard | Tổng quan theo vai trò | ALL |
| /me/profile | Hồ sơ của tôi (tab) | ALL |
| /me/attendance?month= | Bảng công của tôi | ALL |
| /me/late/[id] | Giải trình lượt đi trễ (link trong mail) | Chủ lượt trễ |
| /me/makeup | Đăng ký công bù của tôi | ALL |
| /me/makeup/new | Tạo đăng ký công bù | ALL |
| /me/makeup/[id] | Chi tiết / sửa đăng ký công bù | Chủ đăng ký |
| /me/trips | Chuyến công tác của tôi, nộp báo cáo | ALL |
| /inbox | Hộp việc cần xử lý | MGR, LDR, HR |
| /team/attendance?month= | Công & đi trễ của đơn vị | MGR (phạm vi), LDR, HR |
| /team/warnings?month= | Cảnh báo đi trễ trong tháng | MGR (phạm vi), LDR, HR |
| /ratings | Danh sách kỳ xếp loại | MGR, LDR, HR |
| /ratings/[yyyy-mm] | Bảng xếp loại tháng | MGR (phạm vi), LDR (cấp dưới trực tiếp + xem tất cả), HR (tất cả + chốt) |
| /employees | Danh sách nhân viên | MGR (phạm vi), LDR, HR |
| /employees/new | Thêm nhân viên | HR |
| /employees/import | Nhập hồ sơ từ Excel | HR |
| /employees/[id] | Hồ sơ nhân viên (tab) | MGR (phạm vi, không trường nhạy cảm), LDR, HR |
| /profile-requests | Yêu cầu thay đổi hồ sơ | HR |
| /unions | Tổng quan đoàn thể (số lượng theo tổ chức/đơn vị) | HR, LDR, cán bộ phụ trách tổ chức |
| /unions/[orgCode] | Danh sách thành viên 1 tổ chức (DOAN, HOIPN, DANG, CONGDOAN) | HR, LDR, cán bộ phụ trách tổ chức đó; DANG cần party.view |
| /trips | Sổ công tác nước ngoài | HR, LDR (xem) |
| /trips/new | Tạo chuyến công tác | HR |
| /trips/[id] | Chi tiết chuyến công tác | HR, LDR (xem) |
| /awards | Danh sách khen thưởng | HR, LDR (xem) |
| /awards/new | Nhập quyết định khen thưởng (nhiều người) | HR |
| /awards/eligibility | Danh sách gợi ý đủ điều kiện xét | HR |
| /attendance/imports | Lịch sử nhập chấm công + nhập mới | HR |
| /attendance/imports/[id] | Kết quả một lô nhập | HR |
| /attendance/late | Tất cả lượt đi trễ | HR |
| /attendance/leaves | Ngày nghỉ có phép | HR |
| /reports | Trung tâm báo cáo (xuất Excel) | HR, LDR |
| /notifications | Tất cả thông báo | ALL |
| /account | Tài khoản: đổi mật khẩu, tùy chọn email | ALL |
| /admin/org-units | Cây đơn vị | ADM |
| /admin/users | Tài khoản & phân quyền | ADM (HR được tạo tài khoản EMPLOYEE) |
| /admin/shifts | Ca làm việc | ADM |
| /admin/holidays | Lịch nghỉ lễ | ADM, HR |
| /admin/rules | Ngưỡng, hạn, quy tắc gợi ý | ADM |
| /admin/catalogs | Danh mục: đoàn thể, danh hiệu, lý do trễ, quốc gia | ADM |
| /admin/email-templates | Mẫu email | ADM |
| /admin/email-outbox | Nhật ký gửi mail | ADM |
| /admin/audit-log | Nhật ký kiểm toán | ADM, HR (chỉ sự kiện nghiệp vụ) |
| /403, /404, /500 | Trang lỗi | ALL |

## 2. Navigation shell
### 2.1 Sidebar theo vai trò
Sidebar chia 3 nhóm có tiêu đề nhỏ: Cá nhân, Quản lý, Quản trị. Nhóm không có mục nào thì ẩn cả tiêu đề. Một người có nhiều vai trò thấy hợp các mục.
| Mục sidebar | EMP | MGR | HR | LDR | ADM |
| Tổng quan | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cá nhân: Hồ sơ của tôi · Chấm công của tôi · Công bù · Công tác của tôi | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cần xử lý (số đếm) | — | ✓ | ✓ | ✓ | — |
| Nhân viên | — | ✓ (phạm vi) | ✓ | ✓ | — |
| Chấm công đơn vị · Cảnh báo đi trễ | — | ✓ | ✓ | ✓ | — |
| Xếp loại tháng | — | ✓ | ✓ | ✓ | — |
| Nhập chấm công · Lượt đi trễ · Nghỉ có phép | — | — | ✓ | — | — |
| Đoàn thể | — | — | ✓ | ✓ | — |
| Công tác nước ngoài | — | — | ✓ | ✓ (xem) | — |
| Thi đua khen thưởng | — | — | ✓ | ✓ (xem) | — |
| Báo cáo | — | — | ✓ | ✓ | — |
| Quản trị: Đơn vị · Tài khoản · Ca làm việc · Ngày lễ · Quy tắc · Danh mục · Mẫu email · Nhật ký mail · Nhật ký | — | — | Ngày lễ, Nhật ký | — | ✓ |

Cán bộ phụ trách đoàn thể (Bí thư Đoàn, Chủ tịch Công đoàn, Chủ tịch Hội PN) thấy thêm mục “Đoàn thể”, chỉ với tổ chức mình phụ trách.
### 2.2 Top bar
- Trái: nút mở sidebar (mobile) + logo/tên đơn vị → /dashboard.
- Giữa: ô tìm nhân viên (MGR/HR/LDR), placeholder “Tìm theo tên, mã NV, số điện thoại…”, phím tắt Ctrl+K.
- Phải: chuông thông báo (số chưa đọc) · avatar.
### 2.3 Chuông thông báo
- Panel thả xuống, 10 thông báo gần nhất, mới nhất trên cùng; mỗi dòng: icon loại, nội dung ngắn, thời gian tương đối, chấm chưa đọc.
- Bấm → đi tới trang liên quan và đánh dấu đã đọc. “Đánh dấu tất cả đã đọc” ở đầu, “Xem tất cả” → /notifications ở cuối.
- Làm mới mỗi 60 giây (TanStack Query) và khi cửa sổ được focus lại.
### 2.4 Menu avatar
- Họ tên, mã NV, đơn vị (không bấm được).
- Hồ sơ của tôi → /me/profile · Tài khoản → /account · Hướng dẫn sử dụng (link tài liệu theo vai trò) · Đăng xuất → xóa phiên, về /login.
### 2.5 Breadcrumb
Hiển thị trên trang cấp 2 trở lên, giữa top bar và nội dung. Ví dụ: Nhân viên › Nguyễn Văn A › Thân nhân. Mọi mục trừ mục cuối là link.
## 3. Luồng xác thực
| Xác thực — mọi người dùng |
| Route công khai: /login /forgot-password /reset-password/[token] /activate/[token]. Không có tự đăng ký. |

| Kích hoạt tài khoản |
| Route: /activate/[token] | Vai trò: Công khai (token từ mail kích hoạt) |

- Hiển thị họ tên và email (chỉ đọc) để nhân viên xác nhận đúng người.
- Trường: Mật khẩu mới, Nhập lại mật khẩu (≥ 8 ký tự, có chữ và số). Nút “Kích hoạt”.
- Thành công → tự đăng nhập → /welcome.
- Token hết hạn (7 ngày) hoặc đã dùng: “Liên kết đã hết hạn. Vui lòng liên hệ phòng Nhân sự để được gửi lại.”
| Đăng nhập |
| Route: /login | Vai trò: Công khai |

- Trường: Email công ty, Mật khẩu. Nút “Đăng nhập”; link “Quên mật khẩu?”. Nút “Đăng nhập bằng Microsoft 365” chỉ hiện khi bật SSO.
- Thành công → callbackUrl (nếu có, chỉ chấp nhận đường dẫn nội bộ) hoặc /dashboard. Nếu must_change_password → /account?force=1.
- Sai: lỗi chung dưới form “Email hoặc mật khẩu không đúng.”
- Sai 5 lần: “Tài khoản tạm khóa 15 phút do đăng nhập sai nhiều lần.”
- Tài khoản bị khóa (nghỉ việc): “Tài khoản đã ngừng hoạt động. Liên hệ phòng Nhân sự.”
| Quên / đặt lại mật khẩu |
| Route: /forgot-password → email → /reset-password/[token] | Vai trò: Công khai |

- Nhập email → luôn hiện “Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn trong vài phút.”
- Link hiệu lực 30 phút, dùng 1 lần. Trang đặt lại: 2 trường mật khẩu + nút “Đặt mật khẩu”.
- Thành công → /login + toast “Đã đổi mật khẩu. Vui lòng đăng nhập lại.” Mọi phiên cũ bị thu hồi.
### 3.1 Lần đăng nhập đầu — kiểm tra hồ sơ
| Kiểm tra hồ sơ của bạn |
| Route: /welcome | Vai trò: ALL, chỉ lần đầu (cờ profile_reviewed_at rỗng) |

- Một trang, 3 khối có dấu tích xanh/vàng: Liên lạc (SDT, email cá nhân) · CCCD & địa chỉ · Thân nhân đóng bảo hiểm. Khối thiếu trường bắt buộc hiện màu vàng + nút “Bổ sung”.
- “Bổ sung” mở đúng tab trong /me/profile, quay lại /welcome sau khi lưu.
- Nút “Thông tin đã đúng” → ghi profile_reviewed_at → /dashboard. Nút “Để sau” → /dashboard (trang này hiện lại lần đăng nhập sau, tối đa 3 lần).
## 4. Luồng Nhân viên (EMPLOYEE)
| Nhân viên |
| Người dùng đông nhất. Chỉ thấy dữ liệu của mình. Mọi màn hình dùng tốt ở chiều rộng 360px. |

| Tổng quan nhân viên |
| Route: /dashboard | Vai trò: EMPLOYEE |

Khối “Việc cần làm” (trên cùng, chỉ hiện khi có)
- Lượt trễ chờ giải trình: ngày, số phút, hạn còn lại (đỏ nếu < 24 giờ), nút “Giải trình” → /me/late/[id].
- Đăng ký công bù bị yêu cầu bổ sung → /me/makeup/[id].
- Báo cáo công tác chưa nộp → /me/trips.
- Hồ sơ thiếu trường bắt buộc / CCCD sắp hết hạn → /me/profile.
Thẻ số liệu tháng này
- Số lượt đi trễ / số lượt tính ngưỡng, kèm thanh “còn X lượt trước cảnh báo mức 1”.
- Tổng phút trễ.
- Xếp loại tháng gần nhất đã chốt (A/B/C) + link xem 12 tháng.
- Danh hiệu gần nhất.
| Trạng thái rỗng |
| Không có việc cần làm: khối hiện 1 dòng “Bạn không có việc cần xử lý.” Chưa có xếp loại: thẻ hiện “Chưa có”. |

| Giải trình đi trễ |
| Route: /me/late/[id] | Vai trò: Chủ lượt trễ (người khác → 403) |

Màn hình quan trọng nhất của luồng EMPLOYEE: mở từ mail, hoàn thành dưới 1 phút.
- Đầu trang: ngày (Thứ, dd/mm/yyyy), giờ vào ca, giờ chấm công, số phút trễ, “Đây là lượt thứ N trong tháng”, hạn giải trình (đếm ngược).
- Trường: Nhóm lý do (radio, bắt buộc) · Nội dung (textarea ≥ 10 ký tự) · Minh chứng (tùy chọn, ảnh/PDF ≤ 5 MB, chụp trực tiếp từ camera trên điện thoại).
- Chọn “Quên chấm công” → hiện thêm trường “Giờ vào thực tế” (bắt buộc, không muộn hơn giờ chấm công).
- Chọn “Làm việc bên ngoài theo phân công” → hiện gợi ý “Ghi rõ người phân công và địa điểm”.
- Nút chính “Gửi giải trình”; nút phụ “Đăng ký làm bù thay vì giải trình” → /me/makeup/new?late=[id] (điền sẵn ngày cần bù).
- Sau khi gửi: trang chuyển sang chế độ xem, nhãn “Chờ duyệt”, có nút “Sửa” cho đến khi quản lý duyệt.
- Đã duyệt: hiện kết quả + ghi chú của quản lý. Quá hạn mà chưa gửi: form khóa, nhãn “Không giải trình”.
| Bảng công của tôi |
| Route: /me/attendance?month=yyyy-mm | Vai trò: ALL |

- Chọn tháng (mặc định tháng hiện tại). Trên desktop: bảng ngày; trên mobile: danh sách thẻ theo ngày.
- Mỗi ngày: thứ/ngày, giờ vào, giờ ra, loại ngày (Làm việc / Nghỉ lễ / Nghỉ phép / Công tác / Làm bù / Cuối tuần), số phút trễ, trạng thái giải trình (badge). Dòng có trễ bấm được → /me/late/[id].
- Tổng kết cuối: số ngày công, số lượt trễ, lượt tính ngưỡng, giờ đã bù.
- Ghi chú nhỏ: “Dữ liệu cập nhật đến ngày dd/mm (lần nhập chấm công gần nhất)”.
| Đăng ký công bù |
| Route: /me/makeup/new, /me/makeup/[id] | Vai trò: ALL |

- Bước 1 — Cần bù gì: chọn 1–n lượt trễ chưa được chấp nhận trong 30 ngày, hoặc nhập ngày vắng/về sớm + số giờ. Hệ thống tính tổng phút cần bù.
- Bước 2 — Kế hoạch làm bù: thêm 1–n buổi (ngày, từ giờ – đến giờ), nội dung công việc, file kế hoạch bắt buộc (PDF/DOCX/XLSX ≤ 10 MB). Hiện tổng phút đăng ký so với phút cần bù; chặn gửi nếu ít hơn.
- Kiểm tra: buổi bù không trùng ca làm việc thường, trong 30 ngày và trước hạn chốt công.
- Nút “Gửi duyệt”. Danh sách /me/makeup: trạng thái Chờ duyệt / Cần bổ sung / Đã duyệt / Từ chối / Đã bù / Bù thiếu / Đã hủy. Hủy được khi đang Chờ duyệt.
| Hồ sơ của tôi |
| Route: /me/profile?tab= | Vai trò: ALL |

- Tab: Thông tin · Giấy tờ & địa chỉ · Thân nhân · Đoàn thể (chỉ xem) · Công tác (chỉ xem) · Thành tích (chỉ xem) · Xếp loại (chỉ xem, tháng đã chốt).
- Trường liên lạc và nơi ở hiện tại: sửa trực tiếp, lưu ngay.
- CCCD, địa chỉ thường trú, thân nhân: nút “Đề nghị thay đổi” mở form + ô tải minh chứng; sau khi gửi hiện biểu ngữ vàng “Đang chờ phòng Nhân sự duyệt” và khóa sửa nhóm đó đến khi có kết quả.
- Số CCCD hiển thị đã che (0790****1234), nút con mắt để xem đầy đủ (ghi audit).
| Công tác của tôi |
| Route: /me/trips | Vai trò: ALL |

- Danh sách chuyến mình tham gia: quốc gia, thời gian, trạng thái. Chuyến “Đã về” có nút “Nộp báo cáo” (file + tóm tắt ≤ 1.000 ký tự), hiện số ngày còn lại trong hạn 15 ngày.
## 5. Luồng Quản lý trực tiếp (MANAGER)
| Quản lý trực tiếp |
| Duyệt giải trình và công bù, theo dõi đi trễ, xếp loại tháng. Mọi dữ liệu giới hạn trong đơn vị mình quản lý và đơn vị con. |

| Tổng quan quản lý |
| Route: /dashboard | Vai trò: MANAGER |

- Thẻ: Việc chờ duyệt (số, → /inbox) · Lượt trễ tháng này của đơn vị · Người đang bị cảnh báo (→ /team/warnings) · Tiến độ xếp loại kỳ đang mở (x/y người, hạn ngày 5).
- Bảng “Top đi trễ tháng này” (5 người): tên, số lượt, lượt tính ngưỡng, mức cảnh báo.
- Bên dưới: khối “Việc của tôi” giống dashboard nhân viên (quản lý cũng là nhân viên).
| Hộp việc cần xử lý |
| Route: /inbox?type= | Vai trò: MANAGER, LEADER, HR |

- Tab lọc: Tất cả · Giải trình đi trễ · Công bù · Thay đổi hồ sơ (chỉ HR). Mỗi tab có số đếm.
- Bảng: ô chọn, nhân viên, loại, ngày liên quan, tóm tắt (lý do / số phút), gửi lúc, số ngày chờ (đỏ nếu > 3 ngày làm việc). Sắp xếp cũ nhất trước.
- Bấm dòng → drawer bên phải với chi tiết đầy đủ, file đính kèm (xem trước ảnh/PDF), lịch sử trễ tháng này của người đó, và nút hành động:
  - Giải trình: “Chấp nhận” / “Không chấp nhận” (bắt buộc ghi chú).
  - Công bù: “Duyệt” / “Yêu cầu bổ sung” (bắt buộc ghi chú) / “Từ chối” (bắt buộc ghi chú); với “Bù thiếu”: “Xác nhận đã bù” / “Không xác nhận”.
- Chọn nhiều dòng giải trình → thanh hành động “Chấp nhận (n)”. Không có từ chối hàng loạt (vì cần ghi chú từng người).
- Sau khi xử lý: dòng biến mất, toast “Đã chấp nhận giải trình của Nguyễn Văn A”, drawer tự mở mục kế tiếp.
| Trạng thái rỗng |
| “Không có việc chờ duyệt.” dưới tiêu đề cột. |

| Chấm công đơn vị |
| Route: /team/attendance?month=&unit= | Vai trò: MANAGER (phạm vi), LEADER, HR |

- Bảng tổng hợp: mỗi dòng 1 nhân viên — ngày công, số lượt trễ, chờ giải trình, chấp nhận, không chấp nhận, không giải trình, đã bù, tổng phút trễ, mức cảnh báo.
- Bấm tên → bảng công chi tiết của người đó (cùng giao diện /me/attendance, chỉ xem).
- Nút “Xuất Excel”.
| Cảnh báo đi trễ |
| Route: /team/warnings?month= | Vai trò: MANAGER (phạm vi), LEADER, HR |

- Bảng: nhân viên, đơn vị, mức (badge 1/2/3), số lượt tính ngưỡng, tổng phút, ngày gửi cảnh báo. Lọc theo mức.
| Bảng xếp loại tháng |
| Route: /ratings/[yyyy-mm] | Vai trò: MANAGER (người mình xếp), LEADER (trưởng bộ phận) |

- Đầu trang: tháng, trạng thái kỳ (Đang mở / Đã chốt), hạn nộp, tiến độ “Đã xếp 12/18”, thống kê A/B/C hiện tại (và cảnh báo vàng nếu tỷ lệ A vượt trần).
- Bảng: nhân viên · ngày công · lượt trễ tính ngưỡng · vắng không phép · mức cảnh báo · Gợi ý (badge xám) · Xếp loại (3 nút A/B/C) · Nhận xét.
- Nút “Áp gợi ý cho các dòng chưa xếp”.
- Chọn khác gợi ý hoặc chọn C → ô nhận xét chuyển bắt buộc (viền đỏ nếu trống).
- Lưu tự động từng dòng (debounce 800 ms, chấm xanh “Đã lưu”).
- Nút “Nộp xếp loại” chỉ bật khi mọi dòng đã có kết quả hợp lệ → dialog xác nhận → trạng thái bộ phận “Đã nộp”. Sau khi nộp vẫn sửa được cho đến khi HR chốt.
- Kỳ đã chốt: toàn bộ chỉ xem, biểu ngữ “Kỳ đã chốt ngày dd/mm bởi …”.
| Trạng thái rỗng |
| Kỳ chưa mở (trước ngày 1): /ratings hiện các kỳ cũ, không có kỳ mới. |

### 5.1 Sơ đồ trạng thái lượt đi trễ
Quá hạn = 2 ngày làm việc kể từ lúc gửi mail. Khi công bù bị từ chối hoặc bù thiếu mà quản lý không xác nhận, lượt trễ trở về trạng thái trước khi đăng ký bù; nếu trạng thái đó là Chờ giải trình và đã quá hạn thì chuyển thẳng sang Không giải trình. Thời gian nằm ở Chờ làm bù không tính vào hạn giải trình.
## 6. Luồng Cán bộ Nhân sự (HR)
| Cán bộ Nhân sự |
| Sở hữu dữ liệu gốc: hồ sơ, đoàn thể, công tác, khen thưởng, chấm công; chốt kỳ xếp loại. Dùng máy tính. |

| Tổng quan HR |
| Route: /dashboard | Vai trò: HR |

- Thẻ: Tổng nhân sự đang làm việc · Yêu cầu thay đổi hồ sơ chờ duyệt · Đang ở nước ngoài hôm nay · Lần nhập chấm công gần nhất (ngày, trạng thái) · Kỳ xếp loại đang mở (số bộ phận đã nộp / tổng).
- Danh sách “Cần chú ý”: CCCD/hộ chiếu sắp hết hạn, báo cáo công tác quá hạn, Đoàn viên đủ 30 tuổi, Đảng viên dự bị > 12 tháng (chỉ với party.view), hồ sơ thiếu trường.
- Biểu đồ: tỷ lệ A/B/C 6 tháng gần nhất; số lượt trễ theo tháng.
| Danh sách nhân viên |
| Route: /employees?q=&unit=&union=&status= | Vai trò: HR, LEADER, MANAGER (phạm vi) |

- Bộ lọc: từ khóa, đơn vị (cây), đoàn thể (chọn nhiều, chế độ VÀ/HOẶC), trạng thái (Đang làm / Nghỉ việc), giới tính, hồ sơ thiếu.
- Cột: ảnh, mã NV, họ tên, đơn vị, chức vụ, SDT, nhãn đoàn thể (chip nhỏ ĐTN / HPN / ĐV / CĐ — chip ĐV chỉ hiện với party.view), trạng thái.
- HR: nút “+ Thêm nhân viên”, “Nhập từ Excel”, “Xuất Excel” (theo bộ lọc đang áp dụng).
| Hồ sơ nhân viên |
| Route: /employees/[id]?tab= | Vai trò: HR (sửa), LEADER (xem), MANAGER (xem, ẩn trường nhạy cảm) |

- Đầu trang: ảnh, họ tên, mã NV, đơn vị, chức vụ, chip đoàn thể, badge cảnh báo (nếu có).
- Tab Thông tin: cơ bản, liên lạc, bảo hiểm. HR sửa trực tiếp (không qua duyệt), mọi thay đổi vào tab Lịch sử.
- Tab Giấy tờ & địa chỉ: CCCD (che, nút xem đầy đủ cần pii.view + ghi audit), ảnh 2 mặt, địa chỉ, hộ chiếu.
- Tab Thân nhân: bảng thân nhân, cột “Đang đóng BHYT” (badge), nút thêm/sửa/ngưng.
- Tab Đoàn thể: mỗi tổ chức 1 thẻ (ngày gia nhập, chi đoàn/chi bộ/tổ, chức vụ, trạng thái). Nút “Thêm vào tổ chức”, “Kết thúc sinh hoạt”. Thẻ Đảng chỉ hiện với party.view.
- Tab Công tác, Thành tích, Xếp loại (lưới 12 tháng A/B/C), Chấm công (nhúng bảng công theo tháng).
- Tab Lịch sử: ai sửa gì, lúc nào, cũ → mới (giá trị nhạy cảm hiển thị đã che).
- Nút “Cho nghỉ việc”: dialog nhập ngày nghỉ → trạng thái Nghỉ việc, khóa tài khoản, loại khỏi kỳ xếp loại từ tháng sau.
| Duyệt thay đổi hồ sơ |
| Route: /profile-requests (cũng xuất hiện trong /inbox) | Vai trò: HR |

- Drawer hiển thị bảng so sánh 2 cột Cũ / Mới, trường thay đổi tô vàng, ảnh minh chứng phóng to được.
- “Duyệt” → ghi vào hồ sơ + lịch sử + mail cho nhân viên. “Từ chối” → bắt buộc lý do.
| Nhập hồ sơ / khen thưởng từ Excel |
| Route: /employees/import, /awards/new?mode=import | Vai trò: HR |

- Bước 1: tải file mẫu (.xlsx có sheet hướng dẫn và danh mục), tải file lên.
- Bước 2: xem trước — bảng dòng hợp lệ / lỗi (cột “Lỗi” ghi rõ, vd. “Dòng 14: CCCD phải có 12 chữ số”). Chọn “Tạo mới” hoặc “Cập nhật nếu trùng mã NV”.
- Bước 3: “Nhập n dòng hợp lệ” → kết quả + nút tải file lỗi để sửa rồi nhập lại.
| Nhập chấm công |
| Route: /attendance/imports → /attendance/imports/[id] | Vai trò: HR |

- Danh sách lô đã nhập: ngày nhập, người nhập, khoảng ngày dữ liệu, số dòng, số lượt trễ mới, trạng thái.
- Nút “Nhập file chấm công” → dialog: chọn file, chọn mẫu ánh xạ cột đã lưu (hoặc ánh xạ mới: cột mã chấm công, ngày, giờ, định dạng ngày) → xem trước 20 dòng đầu + cảnh báo mã chấm công không khớp nhân viên nào.
- Xác nhận → trang lô với thanh tiến độ (poll 3 giây): Đang chờ → Đang xử lý → Xong / Lỗi.
- Xong: tóm tắt — số bản ghi, số bỏ qua (trùng), mã không khớp, số lượt trễ mới, số mail đã xếp hàng, số buổi công bù đã đối chiếu.
| Lưu ý ngày bắt đầu tính trễ |
| Nếu file có dữ liệu trước “Ngày bắt đầu tính đi trễ” (cấu hình), dialog hiện cảnh báo vàng: “x dòng trước ngày dd/mm sẽ được lưu nhưng không tạo lượt trễ và không gửi mail.” |

| Nghỉ có phép |
| Route: /attendance/leaves | Vai trò: HR |

- Bảng ngày nghỉ: nhân viên, từ ngày – đến ngày, buổi (Cả ngày / Sáng / Chiều), loại, ghi chú. Thêm lẻ hoặc nhập Excel.
- Thêm nghỉ cho ngày đã có lượt trễ → lượt trễ đó tự chuyển sang “Đã hủy (nghỉ có phép)” và không tính ngưỡng.
| Chốt kỳ xếp loại |
| Route: /ratings/[yyyy-mm] | Vai trò: HR |

- Giống bảng của quản lý nhưng toàn đơn vị, nhóm theo bộ phận; cột “Trạng thái bộ phận” (Chưa nộp / Đã nộp).
- Nút “Nhắc bộ phận chưa nộp” (gửi mail ngay).
- Nút “Chốt kỳ”: bật khi mọi bộ phận đã nộp; HR vẫn có thể “Chốt dù còn thiếu” (bắt buộc ghi lý do, người chưa xếp nhận kết quả gợi ý). Sau khi chốt: khóa, gửi mail kết quả, bật “Xuất Excel theo mẫu”.
- “Mở lại kỳ”: bắt buộc lý do, ghi audit.
| Công tác nước ngoài |
| Route: /trips, /trips/new, /trips/[id] | Vai trò: HR (sửa), LEADER (xem) |

- Danh sách: tab Đang công tác · Sắp đi · Đã về chưa báo cáo · Tất cả. Cột: số quyết định, quốc gia, mục đích, ngày đi–về, số người, trưởng đoàn, trạng thái.
- Tạo chuyến: thông tin quyết định + file, quốc gia (chọn nhiều), thời gian, kinh phí, thêm người đi (ô tìm nhân viên), đánh dấu trưởng đoàn. Khi thêm người, hiện ngay cảnh báo: chưa có hộ chiếu / hộ chiếu còn < 6 tháng / trùng chuyến khác / là Đảng viên (chỉ với party.view).
- Chi tiết: dòng thời gian trạng thái, danh sách người đi + tình trạng nộp báo cáo, nút “Ghi ngày về thực tế”, “Hủy chuyến”.
| Thi đua khen thưởng |
| Route: /awards, /awards/new, /awards/eligibility | Vai trò: HR (sửa), LEADER (xem) |

- Danh sách: lọc theo danh hiệu, đợt, đơn vị; cột nhân viên, danh hiệu, đợt, số/ngày quyết định, tiền thưởng.
- Nhập quyết định: chọn danh hiệu + đợt + số/ngày quyết định + file, rồi chọn danh sách nhân viên (hoặc dán mã NV, hoặc từ Excel). Người đã có danh hiệu này trong đợt → báo trùng.
- Gợi ý đủ điều kiện: chọn danh hiệu + đợt → bảng nhân viên với số tháng A/B/C trong đợt và kết luận Đủ / Không đủ (kèm lý do). Nút “Xuất danh sách đề cử”. Danh hiệu Gia đình Tân Cảng: không có gợi ý tự động cho đến khi đơn vị cung cấp tiêu chí.
| Đoàn thể |
| Route: /unions, /unions/[orgCode] | Vai trò: HR, LEADER, cán bộ phụ trách tổ chức |

- /unions: 4 thẻ tổ chức với số thành viên đang sinh hoạt; bảng số lượng theo đơn vị × tổ chức.
- /unions/[orgCode]: danh sách thành viên, lọc theo chi đoàn/chi bộ/tổ, chức vụ, trạng thái; thêm hàng loạt (chọn nhiều nhân viên); xuất Excel.
## 7. Luồng Ban Giám đốc (LEADER)
| Tổng quan lãnh đạo |
| Route: /dashboard | Vai trò: LEADER |

- Thẻ: sĩ số (đang làm, vào mới / nghỉ trong tháng), cơ cấu đoàn thể, đang ở nước ngoài hôm nay (bấm → danh sách), tỷ lệ A/B/C tháng đã chốt gần nhất, số người cảnh báo mức 2–3.
- Biểu đồ: xếp loại theo bộ phận; đi trễ theo tháng.
- Việc cần làm: xếp loại trưởng bộ phận (nếu kỳ đang mở), giải trình của trưởng bộ phận.
- Mọi trang quản lý khác (nhân viên, công tác, khen thưởng, báo cáo) ở chế độ chỉ xem: ẩn mọi nút tạo/sửa/xóa.
## 8. Luồng Quản trị hệ thống (ADMIN)
| Quản trị |
| Cấu hình không cần sửa code. ADMIN không xem được CCCD, thân nhân, thông tin Đảng viên. |

| Màn hình | Route | Nội dung chính |
| Cây đơn vị | /admin/org-units | Cây kéo-thả để đổi cấp cha; mỗi nút: mã, tên, quản lý, ca mặc định. Không xóa đơn vị còn nhân viên. |
| Tài khoản | /admin/users | Danh sách tài khoản, vai trò (chọn nhiều), quyền bổ sung (pii.view, party.view, phụ trách tổ chức), gửi lại mail kích hoạt, khóa/mở. Gán quyền nhạy cảm yêu cầu nhập lý do. |
| Ca làm việc | /admin/shifts | Tên ca, giờ vào/ra, nghỉ trưa, ngày trong tuần, ân hạn; gán cho đơn vị hoặc cá nhân, có ngày hiệu lực. |
| Ngày lễ | /admin/holidays | Lịch theo năm; ngày nghỉ bù và ngày làm bù toàn đơn vị (vd. đi làm Thứ 7 bù nghỉ lễ). |
| Quy tắc | /admin/rules | Hạn giải trình, ngưỡng 3 mức, hạn xếp loại, quy tắc gợi ý A/B/C, trần tỷ lệ A, tiêu chí gợi ý thi đua, ngày bắt đầu tính trễ, hạn nộp báo cáo công tác. Mỗi lần lưu tạo phiên bản mới có ngày hiệu lực. |
| Danh mục | /admin/catalogs | Tab: Tổ chức đoàn thể · Danh hiệu · Nhóm lý do trễ · Quốc gia · Quan hệ thân nhân. Ẩn thay vì xóa khi đã được dùng. |
| Mẫu email | /admin/email-templates | Sửa tiêu đề + đoạn nội dung; danh sách biến dùng được; xem trước với dữ liệu mẫu; gửi thử cho chính mình. |
| Nhật ký mail | /admin/email-outbox | Lọc theo trạng thái (Chờ / Đã gửi / Lỗi), mẫu, người nhận; nút “Gửi lại” cho mail lỗi. |
| Nhật ký kiểm toán | /admin/audit-log | Lọc theo người, hành động, đối tượng, thời gian; chỉ xem, xuất CSV. |

## 9. Tính năng chung
### 9.1 Tìm nhân viên
- Ô tìm trên top bar (MGR/HR/LDR), mở bằng Ctrl+K. Gõ ≥ 2 ký tự, debounce 300 ms, tìm theo họ tên (không dấu vẫn ra: “nguyen van a” khớp “Nguyễn Văn A”), mã NV, SDT.
- Tối đa 8 kết quả: ảnh, họ tên, mã NV, đơn vị. Enter → hồ sơ. Kết quả tuân theo phạm vi quyền (MANAGER chỉ thấy đơn vị mình).
- Không tìm theo số CCCD (tránh dò dữ liệu nhạy cảm).
### 9.2 Thông báo
Mọi sự kiện tạo thông báo trong ứng dụng; sự kiện cần hành động có thêm email.
| Sự kiện | Người nhận | Trong app | Email |
| Phát hiện lượt đi trễ | Nhân viên | ✓ | ✓ |
| Sắp hết hạn giải trình (còn 1 ngày làm việc) | Nhân viên | ✓ | ✓ |
| Nhân viên gửi giải trình / đăng ký công bù | Quản lý trực tiếp | ✓ | ✓ |
| Kết quả duyệt giải trình / công bù | Nhân viên | ✓ | ✓ |
| Kết quả đối chiếu buổi bù | Nhân viên (+ quản lý nếu bù thiếu) | ✓ | ✓ |
| Cảnh báo đi trễ mức 1 / 2 / 3 | Theo bảng mức cảnh báo (PRD 5.7.3) | ✓ | ✓ |
| Mở kỳ xếp loại / nhắc hạn | Quản lý, LEADER | ✓ | ✓ |
| Kỳ xếp loại đã chốt | Nhân viên | ✓ | ✓ |
| Thay đổi hồ sơ chờ duyệt | HR | ✓ | — (gộp trong mail tổng hợp hằng ngày) |
| Kết quả duyệt thay đổi hồ sơ | Nhân viên | ✓ | ✓ |
| Được thêm vào chuyến công tác | Người đi | ✓ | — |
| Hạn nộp báo cáo công tác / quá hạn | Người đi; HR khi quá hạn | ✓ | ✓ |
| Được ghi nhận thành tích | Nhân viên | ✓ | — |
| Lô nhập chấm công xong / lỗi | HR người nhập | ✓ | — |

### 9.3 Nhật ký
- Nhật ký kiểm toán ghi: đăng nhập/đăng xuất/đăng nhập sai, xem CCCD đầy đủ, tải ảnh CCCD, xem thông tin Đảng viên, mọi tạo/sửa/xóa/duyệt, chốt/mở kỳ, thay đổi quy tắc và phân quyền, xuất Excel.
- Mỗi dòng: thời gian, người làm, hành động, đối tượng (link), IP, giá trị trước/sau (trường nhạy cảm chỉ ghi “đã thay đổi”).
- Tab Lịch sử trong hồ sơ nhân viên là góc nhìn lọc của cùng nhật ký này.
### 9.4 Tài khoản cá nhân
| Tài khoản |
| Route: /account | Vai trò: ALL |

- Đổi mật khẩu (mật khẩu hiện tại, mới, nhập lại). Với ?force=1: không rời trang được cho đến khi đổi xong.
- Phiên đăng nhập đang mở (thiết bị, thời gian) + “Đăng xuất các thiết bị khác”.
- Tùy chọn email: chỉ được tắt mail thông tin (vd. được ghi nhận thành tích); mail yêu cầu giải trình, cảnh báo, duyệt luôn gửi.
## 10. Trạng thái lỗi và trường hợp biên
### 10.1 Trang lỗi chung
| Route | Khi nào | Nội dung |
| /403 | Truy cập trang/bản ghi ngoài quyền | “Bạn không có quyền xem nội dung này.” + nút về Tổng quan. Không tiết lộ bản ghi có tồn tại hay không. |
| /404 | Route sai hoặc bản ghi không tồn tại | “Không tìm thấy trang.” + nút về Tổng quan. |
| /500 | Lỗi server | “Đã có lỗi xảy ra.” + nút Thử lại + mã lỗi ngắn để báo CNTT. |

### 10.2 Lỗi trong trang
| Tình huống | Cách xử lý |
| File vượt dung lượng | Lỗi dưới ô chọn file: “File vượt quá 10 MB.” (đúng giới hạn của loại file) |
| Sai định dạng file | “Chỉ chấp nhận PDF, DOCX, XLSX.” / “Vui lòng lưu lại file dưới dạng .xlsx hoặc .csv.” |
| File chấm công thiếu cột / sai định dạng ngày | Chặn ở bước xem trước, nêu cột và dòng lỗi đầu tiên |
| Mã chấm công không khớp nhân viên | Không chặn; liệt kê trong kết quả lô + nút “Gán mã cho nhân viên” |
| Lô nhập lỗi giữa chừng | Trạng thái Lỗi + thông điệp; không ghi dở dang (giao dịch); nút “Chạy lại” |
| CCCD trùng người khác | “Số CCCD đã thuộc về một hồ sơ khác. Liên hệ phòng Nhân sự.” (không nêu tên người kia) |
| Giải trình sau hạn | Form khóa, biểu ngữ “Đã quá hạn giải trình lúc HH:mm dd/mm.” + gợi ý đăng ký công bù |
| Tổng giờ bù nhỏ hơn giờ cần bù | Nút Gửi bị khóa, dòng đỏ “Còn thiếu 35 phút.” |
| Buổi bù trùng ca làm việc | Lỗi tại dòng buổi: “Khung giờ này trùng ca làm việc thường.” |
| Xếp khác gợi ý / loại C không nhận xét | Viền đỏ ô nhận xét; nút Nộp khóa, đếm “2 dòng cần nhận xét” |
| Sửa xếp loại kỳ đã chốt | Không có ô sửa; biểu ngữ “Kỳ đã chốt.” |
| Hai người duyệt cùng một yêu cầu | Người sau nhận toast “Yêu cầu này đã được xử lý bởi …” và danh sách tự làm mới |
| Phiên hết hạn | Về /login?callbackUrl=… + toast “Phiên đăng nhập đã hết hạn.”; dữ liệu form đang gõ (giải trình) được giữ tạm trong sessionStorage |
| Gửi mail lỗi | Người dùng không thấy lỗi; ADMIN thấy trong Nhật ký mail; thông báo trong app vẫn được tạo |

### 10.3 Trạng thái rỗng
Quyết định thiết kế: bảng giữ nguyên tiêu đề cột và hiện một dòng chữ xám nói rõ lý do trống. Không hình minh họa, không hướng dẫn bắt đầu.
| Trang | Nội dung khi trống |
| Hộp việc | “Không có việc chờ duyệt.” |
| Bảng công của tôi | “Chưa có dữ liệu chấm công cho tháng này.” |
| Cảnh báo đi trễ | “Không có nhân viên bị cảnh báo trong tháng.” |
| Đăng ký công bù | “Bạn chưa có đăng ký công bù nào.” + nút “Đăng ký” (nút luôn có trên trang) |
| Thân nhân | “Chưa khai báo thân nhân.” |
| Công tác / Thành tích / Đoàn thể (trong hồ sơ) | “Chưa có dữ liệu.” |
| Sổ công tác — tab Đang công tác | “Hiện không có ai đang công tác nước ngoài.” |
| Gợi ý thi đua | “Chưa đủ dữ liệu xếp loại cho đợt này.” hoặc “Chưa cấu hình tiêu chí cho danh hiệu này.” |
| Kết quả tìm kiếm | “Không tìm thấy nhân viên phù hợp.” |

— Hết tài liệu —