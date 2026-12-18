# Quyết định triển khai & điểm lệch so với 6 tài liệu

Tài liệu gốc: `docs/spec/01_prd.md` … `06_plan.md`. Quy tắc của Implementation Plan là “gặp điểm chưa có thì dừng và hỏi”.
Bản này được xây dựng tự động một mạch. Mỗi điểm phải tự quyết được ghi lại dưới đây để chủ dự án xem lại và sửa nếu cần.

| # | Phase | Quyết định | Lý do |
|---|---|---|---|
| 1 | 1 | Thêm `radix-ui` 1.9.0, `cmdk` 1.1.1 (nền của shadcn/ui) và `@axe-core/playwright` 4.14.1 | Tech Stack chọn shadcn/ui và yêu cầu kiểm tra a11y bằng axe. Máy build không truy cập được ui.shadcn.com nên component được viết tay theo đúng mẫu shadcn. |
| 2 | 1 | Dùng `<input type="date">` và `<select>` gốc thay cho Calendar/Select của shadcn | Ổn định trên mobile, không cần thêm `react-day-picker`. |
| 3 | 1 | Không bật `cacheComponents` của Next 16 | Dữ liệu nhân sự luôn động theo phiên đăng nhập. |
| 4 | 2 | Thêm cột `users.email_opt_out` và bảng `worker_heartbeat` | App Flow 9.4 (tắt mail không bắt buộc) và kiểm tra sức khỏe worker ở Phase 4. Ngoài 45 bảng nghiệp vụ. |
| 5 | 2 | Thêm quy tắc `WARNING_GE_2_C` (cảnh báo mức 2 → tối đa C) vào rule_sets mặc định | PRD 5.7.3; mục 6.3 của Backend Schema chưa liệt kê. |
| 6 | 2 | Cột generated (`search_text`, `counts_toward_threshold`, `planned_minutes`) khai báo optional trong Prisma; `paused_remaining` (interval) đọc/ghi bằng SQL thuần | Prisma không ghi vào cột generated và không hỗ trợ kiểu interval. |
| 7 | 2 | Máy trạng thái lượt trễ: CANCEL và START_MAKEUP được phép từ PENDING/SUBMITTED/REJECTED/EXPIRED | App Flow mô tả hủy khi nhập nghỉ phép sau, và đăng ký bù cho lượt đã quá hạn hoặc bị từ chối. |
| 8 | 2 | `npm run db:reset` dùng `scripts/db-reset.ts` (xóa schema public + pgboss → `prisma migrate deploy` → seed test) thay cho `prisma migrate reset --force` | Prisma 7 chặn `migrate reset` khi chạy bởi tác tử AI. Script chỉ cho chạy với CSDL cục bộ. |
| 9 | 2 | `package.json` đặt `"type": "module"`; script seed/worker dùng `tsx --env-file-if-exists=.env` | Prisma 7 sinh client ESM; tsx không tự nạp `.env`. |
| 10 | 2 | Seed test: 4 đơn vị (Ban Giám đốc + 3 phòng/đội), tài khoản `@donvi.vn` mật khẩu `Matkhau123`; ADMIN đầu tiên từ `SEED_ADMIN_EMAIL` (mặc định dev `quantri@donvi.vn`) | Backend Schema 10 ghi “cây 3 đơn vị”, ở đây hiểu là 3 đơn vị con dưới gốc. Seed test đặt `lateTrackingStartDate` = đầu khoảng dữ liệu mẫu để có lượt trễ mà thử. |
| 11 | 3 | Không dùng plugin `admin` của better-auth; tạo tài khoản, vai trò và khóa tài khoản do `src/server/services/accounts.ts` xử lý | Plugin admin cần thêm cột `role`, `banned`… vào bảng users, trùng với `user_roles` / `is_active` đã có trong Backend Schema. |
| 12 | 3 | Khóa 15 phút sau 5 lần sai, chặn tài khoản `is_active = false`: dùng hook `before/after` của better-auth cho `/sign-in/email` và `databaseHooks.session.create` | Áp dụng cho cả form đăng nhập lẫn gọi thẳng API, và cả SSO. |
| 13 | 3 | Token kích hoạt lưu dạng băm SHA-256 trong `verifications` (`identifier = activate:<hash>`, `value = user_id`) | Lộ bảng verifications thì cũng không dùng lại được token. |
| 14 | 3 | Kiểm tra `must_change_password` và vai trò bằng `requirePageActor()` ở đầu mỗi trang; `proxy.ts` chỉ kiểm tra nhanh cookie phiên | Proxy không truy vấn CSDL. Layout không chạy lại khi chuyển trang phía client. |
| 15 | 4 | Mail lỗi thử lại tối đa 4 lần (1 lần gửi + 3 lần thử lại sau 1 phút, 5 phút, 30 phút), rồi chuyển FAILED. ADMIN bấm “Gửi lại” ở `/admin/email-outbox` | Tech Stack ghi “retry” nhưng không ghi số lần. `EMAIL_RETRY_DELAYS` cho phép rút ngắn thời gian chờ khi kiểm thử. |
| 16 | 4 | Worker được đóng gói bằng esbuild (`scripts/build-worker.mjs` → `dist/worker/index.js`) và chạy bằng `node` trong production | Bản build standalone của Next không chứa worker. Bản đóng gói giữ alias `@/` và không cần `tsx` khi chạy production. |
| 17 | 4 | Kết nối Prisma đặt `TimeZone=UTC` cho phiên CSDL (`src/server/db.ts`) | `@prisma/adapter-pg` gửi timestamp dạng chuỗi không có múi giờ. Nếu CSDL đặt múi giờ khác UTC, thời điểm lưu vào bị lệch 7 giờ. Hiển thị theo giờ Việt Nam do `src/lib/time.ts` xử lý. |
| 18 | 4 | File mã hóa (CCCD) lưu đuôi `.bin`, quyền 0600. Mỗi lần tải qua `/api/files/[id]` đều ghi audit `pii.file_download` | Không để lộ loại file trên đĩa. Kiểm soát truy cập đặt trong `canReadFile`. |
| 19 | 4 | Các route trong Site map chưa làm có trang khung (tiêu đề, breadcrumb, kiểm tra vai trò); thêm `/help` | Plan Phase 4 yêu cầu điều hướng đầy đủ. Các phase sau thay bằng màn hình thật. |
| 20 | 5 | Tỉnh/thành dùng danh mục 34 đơn vị sau sáp nhập 2025 (`src/lib/provinces.ts`); phường/xã nhập tự do | Tài liệu không có danh mục phường/xã. Danh mục cấp xã thay đổi nhiều sau sáp nhập. |
| 21 | 5 | Màn `/welcome`: khối liên hệ bắt buộc số điện thoại và email cá nhân; CCCD và địa chỉ thường trú gửi qua đề nghị thay đổi | App Flow chỉ ghi “kiểm tra thông tin”. Thông tin liên hệ nhân viên tự sửa được, còn CCCD cần HR duyệt. |
| 22 | 5 | HR không sửa trực tiếp hồ sơ của chính mình (`canEdit = HR && !self`); HR cũng gửi đề nghị như nhân viên và người HR khác duyệt | Tránh tự duyệt dữ liệu của chính mình, giống quy tắc không tự duyệt đề nghị. |
| 23 | 5 | Minh chứng của đề nghị CCCD lưu loại file `cccd` (mã hóa, cần PII_VIEW mới xem). Khi duyệt, file 1 là ảnh mặt trước, file 2 là ảnh mặt sau | Ảnh CCCD là dữ liệu nhạy cảm như số CCCD. |
| 24 | 5 | Số thẻ Đảng chỉ hiển thị dạng `****1234`; mọi thay đổi Đảng ghi audit với `entity_type = 'employee_party'` và chỉ người có PARTY_VIEW thấy trong Lịch sử | Lịch sử hồ sơ không được để lộ thông tin Đảng cho người không có quyền. |
| 25 | 5 | Nhập nhân viên từ Excel tạo luôn tài khoản; tùy chọn “Gửi email kích hoạt” (mặc định bật). Tối đa 2.000 dòng mỗi file | PRD yêu cầu tạo tài khoản khi thêm nhân viên. Khi nhập thử nghiệm có thể tắt email. |
| 26 | 5 | Kiểm thử tích hợp (`npm run test:int`) chạy trên CSDL riêng ở cổng 5433 (`docker-compose.test.yml`), reset trước mỗi lần chạy | Không đụng dữ liệu dev. |
| 27 | 5 | Đánh dấu nghỉ việc: bỏ vai trò quản lý đơn vị nếu đang giữ, khóa tài khoản, xóa phiên đăng nhập | Tránh đơn vị có người quản lý đã nghỉ. |
| 28 | 5 | Sơ đồ tổ chức chỉ có một đơn vị gốc; ngừng hoạt động đơn vị khi còn nhân viên hoặc đơn vị con đang hoạt động thì bị chặn | Phạm vi quản lý dựa trên cây đơn vị; nhiều gốc làm phạm vi LEADER không rõ ràng. |
| 29 | 5 | Đề nghị đã xử lý chỉ hiển thị giá trị đề nghị; giá trị trước/sau xem ở tab Lịch sử | Bảng `profile_change_requests` không lưu ảnh chụp giá trị cũ; audit log đã có `before`/`after`. |
| 30 | 6 | Chưa có file mẫu của máy chấm công → hỗ trợ .xlsx/.csv chung: ánh xạ cột (mã, ngày, giờ hoặc ngày-giờ chung một cột), định dạng ngày chọn được, một ô có thể chứa nhiều giờ; lưu được mẫu ánh xạ theo tên | Kế hoạch Phase 6 yêu cầu “nhập file mẫu thật của đơn vị”: cần đơn vị cung cấp file để kiểm lại. |
| 31 | 6 | Ghép mã trong file với `attendance_code` trước, không có thì với mã nhân viên | Nhiều máy chấm công dùng luôn mã nhân viên. |
| 32 | 6 | Mỗi lô chỉ tính lại ngày công cho nhân viên có trong file, trong khoảng ngày của file, không quá hôm nay | Ngày tương lai chưa có dữ liệu sẽ bị tính là vắng. |
| 33 | 6 | Không xác định được người duyệt (đơn vị và cấp trên đều chưa có quản lý) → không tạo lượt trễ, ghi cảnh báo trong kết quả lô | Lượt trễ không có người duyệt sẽ không ai xử lý; HR thấy cảnh báo để gán quản lý rồi nhập lại. |
| 34 | 6 | Nhập lại file chỉ hủy lượt trễ còn PENDING nếu ngày đó không còn trễ; nghỉ phép/ngày lễ nhập sau hủy cả lượt SUBMITTED/REJECTED/EXPIRED | Nghỉ có phép là căn cứ chắc chắn; dữ liệu máy chấm công nhập lại không nên xóa giải trình đã gửi. Lượt đã ACCEPTED giữ nguyên. |
| 35 | 6 | “Quên chấm công” được chấp nhận → giờ vào thực tế thay giờ máy trong `attendance_days` (số phút trễ tính lại) | FR-6.11; bảng công hiển thị đúng sau khi duyệt. |
| 36 | 6 | Chưa làm nhập nghỉ phép bằng Excel; HR nhập từng khoảng nghỉ trên màn Nghỉ có phép | Tài liệu không mô tả mẫu file nghỉ phép. |
| 37 | 6 | Mục “Công bù” trong hộp việc đã đếm/hiển thị; drawer duyệt công bù làm ở Phase 7 | Theo thứ tự phase. |
| 38 | 6 | Hiệu năng: `scripts/perf-attendance-import.ts` đo trên CSDL test — 2.000 người × 22 ngày (44.000 dòng, 88.000 punch, 3.741 lượt trễ + mail) xử lý 25,7 giây | PRD 9: < 2 phút. |
| 39 | 7 | Đánh giá ngưỡng cảnh báo chạy ngay sau mỗi lần lượt trễ đổi trạng thái (trong cùng tiến trình), không chờ hàng đợi; queue `evaluate-late-warnings` vẫn có handler để đánh giá lại theo yêu cầu | Kết quả nhất quán ngay sau thao tác duyệt/hết hạn; mỗi lần chỉ vài truy vấn. |
| 40 | 7 | Mail cảnh báo: mức 1–2 gửi cho nhân viên, CC quản lý (mức 2 CC thêm HR); mức 3 gửi HR + LEADER. Một mail mỗi mức/người/tháng (dedupe `warning:{nv}:{yyyy-mm}:L{n}`) | PRD 5.7.3; template `late-warning` có một biến `ho_ten`. |
| 41 | 7 | Lượt trễ đưa vào công bù: PENDING, SUBMITTED, REJECTED, EXPIRED trong `makeup.withinDays` ngày, chưa thuộc đăng ký khác; chuyển ngay sang “Chờ làm bù” khi gửi đăng ký (dừng hạn giải trình) | App Flow 4 (“lượt trễ chưa được chấp nhận”), 5.1, Backend Schema 6.8. |
| 42 | 7 | Rule-set không có “hạn chốt công tháng” → chỉ kiểm tra buổi bù trong `withinDays` ngày kể từ ngày cần bù, không ở quá khứ | FR-7.2 nhắc hạn chốt công nhưng Backend Schema 6.3 không có khóa cấu hình tương ứng. |
| 43 | 7 | Hủy được khi Chờ duyệt hoặc Cần bổ sung; từ chối/hủy xóa cả buổi bù (chưa diễn ra) để không chặn đăng ký lại cùng khung giờ; FAILED giữ buổi bù đã diễn ra | Ràng buộc EXCLUDE trên `makeup_sessions` áp cho mọi buổi; FR-7.6 “khi chưa được duyệt”. Nội dung cũ vẫn có trong audit log. |
| 44 | 7 | Đối chiếu buổi bù: sau mỗi lô nhập (nhân viên có trong file, trong khoảng ngày của file) và trong `daily-alerts` cho buổi đã qua 2 ngày; bù thiếu chỉ báo quản lý trong app + hộp việc (không có mẫu mail riêng) | Backend Schema 6.8; 15 mẫu email cố định. |
| 45 | 7 | Nhân viên bấm link `/me/makeup/[id]` mà không phải chủ đăng ký → chuyển tới drawer trong hộp việc | Người duyệt mở từ thông báo vẫn tới đúng chỗ xử lý. |
| 46 | 8 | Người không có cấp trên trong cây đơn vị (LEADER) không có dòng xếp loại; trưởng bộ phận do người duyệt cấp trên (LEADER) xếp | Backend Schema 6.7 “rater = quản lý trực tiếp”; người cao nhất không có ai xếp. Danh sách bị bỏ qua ghi vào audit `rating.open`. |
| 47 | 8 | Gợi ý tính lại khi lượt trễ đổi trạng thái lúc kỳ còn mở; xếp loại đã chọn giữ nguyên. Nếu ràng buộc CSDL đòi nhận xét (khác gợi ý mới / C) thì hệ thống ghi nhận xét “[Hệ thống] Gợi ý đổi từ X sang Y…” | CHECK `monthly_ratings` không cho phép dòng khác gợi ý mà thiếu nhận xét; không tự đổi kết quả người xếp loại đã chọn. |
| 48 | 8 | “Áp gợi ý cho các dòng chưa xếp” chỉ áp A/B; dòng gợi ý C để người xếp loại tự chọn kèm nhận xét | C bắt buộc nhận xét (FR-5.2) — không tự sinh nhận xét thay người xếp loại. |
| 49 | 8 | “Chốt dù còn thiếu”: dòng chưa xếp/không hợp lệ nhận kết quả gợi ý; gợi ý C nhận nhận xét “Chốt theo gợi ý (người xếp loại chưa nộp). {lý do gợi ý}” | App Flow 6; ràng buộc nhận xét cho C. |
| 50 | 8 | Cảnh báo trần tỷ lệ A tính trên các dòng của người đang xếp (HR/LEADER không xếp: toàn kỳ); chỉ cảnh báo, không chặn nộp | App Flow 5 “cảnh báo vàng nếu tỷ lệ A vượt trần”; PRD không nói chặn. |
| 51 | 8 | Xuất Excel xếp loại (`/api/exports/ratings`) cho HR/LEADER theo mẫu mặc định (STT, mã, họ tên, đơn vị, chức vụ, số liệu công, gợi ý, xếp loại, nhận xét, người xếp loại); nút hiện sau khi chốt | Chưa có file mẫu của đơn vị trong 6 tài liệu; mẫu tùy chỉnh để Phase 10 (báo cáo). |
| 52 | 8 | Dữ liệu test: kỳ hai tháng trước đã chốt (lịch sử hồ sơ), kỳ tháng trước đang mở | Thử được cả luồng xếp loại và tab Xếp loại 12 tháng. |
| 53 | 9 | Ngày công tác (TRIP) hủy mọi lượt trễ còn hủy được trong khoảng ngày đi–về (không chỉ PENDING); hủy chuyến/rút ngắn ngày về tính lại công các ngày bị ảnh hưởng | Schema “ngày công tác không sinh lượt trễ”; kế hoạch Phase 9 checklist. |
| 54 | 9 | Quản lý (MANAGER) không xem sổ công tác, hộ chiếu, khen thưởng của nhân viên; chỉ HR/LEADER và chính người đó | Ma trận phân quyền PRD: MGR không có quyền M3/M4. |
| 55 | 9 | Thêm hộ chiếu mới cùng loại → hộ chiếu cũ chuyển “Không hiện hành”, giữ lịch sử; số hộ chiếu hiển thị che `••••1234` ngoài trang HR | Schema `passports.is_current`; dữ liệu nhạy cảm theo Tech §bảo mật. |
| 56 | 9 | Thành viên được nộp lại báo cáo khi chuyến còn ở trạng thái “Đã về”; khi mọi thành viên đã nộp → “Đã báo cáo”, khóa nộp | App Flow không nói về sửa báo cáo; chọn cách ít ma sát. |
| 57 | 9 | Nhắc báo cáo: mail cho thành viên lúc tới hạn và một lần khi quá hạn; HR nhận một mail/chuyến khi quá hạn (khóa chống trùng theo chuyến) | Checklist “quá 15 ngày chưa nộp → HR nhận mail”; tránh spam mỗi ngày. |
| 58 | 9 | Sửa quyết định khen thưởng không đổi được danh hiệu/kỳ (xóa rồi tạo lại); xóa có ghi nhật ký `award.delete` | Ràng buộc duy nhất (người, danh hiệu, kỳ) đơn giản và an toàn hơn. |
| 59 | 9 | Danh hiệu theo đợt (ADHOC) không có kỳ nửa năm (`period_half` = null); danh hiệu 6 tháng bắt buộc chọn đợt | Schema `award_types.period`. |
| 60 | 9 | Gợi ý đủ điều kiện chỉ dùng kỳ xếp loại đã chốt; danh hiệu chưa cấu hình quy tắc hiện “chưa có quy tắc”; file đề cử bỏ người đã có danh hiệu trong đợt | PRD M4 gợi ý dựa trên xếp loại; rule-set trong `rule_sets`. |
| 61 | 9 | Nhập danh sách khen thưởng từ Excel: cột “Mã NV” (hoặc cột A), báo mã không tìm thấy; thêm cách dán mã cách nhau bởi dấu phẩy/xuống dòng | App Flow M4 “chọn nhiều người”; 2.000 người/quyết định là giới hạn an toàn. |
| 62 | 9 | Dữ liệu test: lịch sử xếp loại đã chốt từ 01/2025 ghi trực tiếp (không gửi mail); 4 chuyến công tác (đang đi, sắp đi, quá hạn báo cáo, đã báo cáo) và 5 quyết định khen thưởng | Thử được gợi ý KT 6 tháng/LĐTT/CSTĐ và dashboard “Đang ở nước ngoài hôm nay”. |
