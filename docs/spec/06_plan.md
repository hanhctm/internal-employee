# Internal Employee — Implementation Plan
| Internal Employee (IE) |
| Implementation Plan |
| Trình tự xây dựng từ cài đặt môi trường đến đưa vào sử dụng. Mỗi phase là một phiên Claude Code độc lập. |
| Version 1.0 | Tháng 12/2026 | Audience: Claude Code |

| Hạng mục | Quyết định |
| Cách build | 13 phase tuần tự (0–12); mỗi phase một phiên Claude Code mới, bắt đầu bằng handoff prompt |
| Môi trường dev | macOS, Linux hoặc Windows + WSL2; lệnh viết cho bash |
| Thứ tự module | Nền tảng → hồ sơ → chấm công & đi trễ → công bù & cảnh báo → xếp loại → công tác & khen thưởng → báo cáo & quản trị. Vòng lặp tháng (chỉ số chính của PRD) xong trước. |
| Chính sách quyết định | Gặp điểm chưa có trong 6 tài liệu → DỪNG và hỏi, không tự quyết |
| Kiểm chứng | Vitest cho src/server/rules mỗi phase có logic; Playwright cho luồng chính từ phase 6; checklist cuối mỗi phase |
| CSDL dev | PostgreSQL 17 + Mailpit trong docker-compose.dev.yml |
| Xử lý lỗi | Mỗi màn hình làm đủ trạng thái lỗi/rỗng theo App Flow 10 ngay trong phase của nó; phase 11 rà soát lại |
| Git | Nhánh main; mỗi phase một nhánh phase-N, merge khi checklist đạt; tag v0.N |
| Đích triển khai | Máy chủ nội bộ của đơn vị, Docker Compose + Nginx |
| Điều kiện bắt đầu | Checklist giả định PRD mục 12.2 đã được đơn vị xác nhận (ít nhất: ca làm việc, file máy chấm công mẫu, SMTP) |

## 1. Tổng quan kế hoạch
Kế hoạch gồm 13 phase tuần tự. Mỗi phase có: phạm vi, handoff prompt dán vào đầu phiên Claude Code, danh sách việc theo thứ tự, và checklist kiểm chứng. Phase sau giả định checklist phase trước đã đạt; mục nào không đạt thì sửa trước khi đi tiếp.
| Ghi chú môi trường |
| Lệnh trong tài liệu viết cho bash. Trên Windows, làm việc trong WSL2 (Ubuntu) và đặt thư mục dự án trong hệ thống file của WSL (~/projects/internal-employee), không đặt trong /mnt/c, để Docker và hot-reload chạy nhanh. |

### 1.1 Tóm tắt các phase
| # | Phase | Phạm vi | PRD | Bảng (Backend Schema) | Kết quả |
| 0 | Môi trường | Cài công cụ, thu thập thông tin SMTP, file chấm công mẫu, giá trị quy tắc | 12.2 | — | Máy dev sẵn sàng |
| 1 | Nền tảng | Scaffold Next.js, package.json, Tailwind 4, font, shadcn/ui, thư mục, Docker dev | — | — | App trắng chạy tại localhost:3000 |
| 2 | Cơ sở dữ liệu | Prisma schema, 16 migration, trigger, seed, mô-đun mã hóa | 6 | Tất cả 45 | Schema đầy đủ, seed chạy được |
| 3 | Xác thực & phân quyền | better-auth, đăng nhập/kích hoạt/đặt lại, getActor, resolveApprover, tài khoản | FR-0.x | users, sessions, user_roles, user_permissions | 5 vai trò đăng nhập được |
| 4 | App shell & hạ tầng | Sidebar, top bar, thông báo, upload/tải file, worker + pg-boss, email outbox, audit | FR-9.4, 9.5 | files, notifications, email_*, audit_logs | Khung ứng dụng + gửi được mail thử |
| 5 | Hồ sơ & đoàn thể | Cây đơn vị, nhân viên, hồ sơ của tôi, yêu cầu thay đổi, nhập Excel, đoàn thể, /welcome | M1, M2 | org_units, employees, employee_identity, dependents, profile_change_requests, union_organizations, memberships, party_member_details | Nhập được toàn bộ hồ sơ |
| 6 | Chấm công & đi trễ | Ca, ngày lễ, nghỉ phép, nhập file chấm công, tính trễ, mail giải trình, hộp việc | M6 (6.1–6.11) | shifts, shift_assignments, holidays, leaves, attendance_*, late_reasons, late_incidents, late_explanations | Luồng giải trình chạy trọn vẹn |
| 7 | Công bù & cảnh báo | Đăng ký công bù, duyệt, đối chiếu, ngưỡng 3 mức | M6 (6.12–6.13), M7 | makeup_*, late_warnings | Cảnh báo và công bù chạy trọn vẹn |
| 8 | Xếp loại tháng | Mở kỳ, gợi ý, bảng xếp loại, nộp, chốt/mở lại, xuất | M5 | rating_periods, rating_submissions, monthly_ratings | Vòng lặp tháng hoàn chỉnh |
| 9 | Công tác & khen thưởng | Hộ chiếu, chuyến đi, báo cáo sau chuyến, quyết định khen thưởng, gợi ý đủ điều kiện | M3, M4 | countries, passports, overseas_trips, trip_*, award_types, awards | Đủ 9 module chức năng |
| 10 | Báo cáo & quản trị | Dashboard theo vai trò, xuất Excel, trang quản trị còn lại | M8, M9 | rule_sets + toàn bộ (đọc) | Mọi màn hình trong Site map có mặt |
| 11 | Hoàn thiện & kiểm thử | Rà soát lỗi/rỗng/mobile/tiếp cận, bộ E2E đầy đủ, kiểm thử phân quyền, tải 2.000 nhân viên | PRD 9 | — | Mọi test xanh |
| 12 | Triển khai | Image Docker, Compose production, Nginx TLS, sao lưu, chuyển đổi dữ liệu, thí điểm | PRD 8 | — | Chạy thật trên máy chủ đơn vị |

## Phase 0 — Môi trường
| PHASE 0 Môi trường |
| Làm thủ công một lần, không dùng Claude Code. Hoàn thành mọi bước trước Phase 1. |

0.1 Cài công cụ
- Node.js 24 LTS (qua nvm install 24), kiểm tra node -v → v24.x.
- Docker Engine + Compose v2 (Linux) hoặc Docker Desktop (macOS/Windows, bật WSL2 backend). Kiểm tra docker compose version.
- Git, VS Code, Claude Code.
0.2 Tạo thư mục dự án — mkdir -p ~/projects/internal-employee && cd $_ && git init.
0.3 Thu thập thông tin từ đơn vị (ghi vào docs/inputs.md, không commit mật khẩu)
- SMTP: host, port, bảo mật (TLS/STARTTLS), tài khoản gửi, địa chỉ gửi. Nếu dùng Microsoft 365: xác nhận tài khoản được phép SMTP AUTH.
- 1–2 file xuất từ máy chấm công thật (đã xóa tên nếu cần) → đặt vào docs/samples/.
- File Excel hồ sơ nhân viên đang dùng (cấu trúc cột) để thiết kế mẫu nhập.
- Câu trả lời cho checklist PRD 12.2 → cập nhật giá trị rule_sets mặc định (Backend Schema 6.3).
- Cây đơn vị và quản lý từng đơn vị.
| Checklist Phase 0 |
| ☐ node -v = v24.x · ☐ docker run hello-world chạy được · ☐ có file chấm công mẫu · ☐ có thông tin SMTP · ☐ checklist PRD 12.2 đã có câu trả lời hoặc được chấp nhận dùng giá trị giả định |

## Phase 1 — Nền tảng
| PHASE 1 Nền tảng |
| Scaffold Next.js · package.json khóa phiên bản · Tailwind 4 · font · shadcn/ui · thư mục · Docker dev |

| Handoff prompt Phase 1 |
| Bạn đang xây dựng Internal Employee (IE), phần mềm quản lý nhân sự nội bộ. Đây là PHASE 1: Nền tảng — dựng dự án và cấu hình đúng như tab Tech Stack và Design System. Chưa làm trang chức năng nào. Tài liệu tham chiếu: PRD, Tech Stack (chính), Design System. Gặp quyết định chưa có trong tài liệu thì DỪNG và hỏi. |

Việc cần làm
- npx create-next-app@16.5.2 . --typescript --tailwind --eslint --app --src-dir --import-alias '@/*' --use-npm.
- Tạo .npmrc (save-exact=true); thay package.json bằng bản ở Tech Stack 14; xóa node_modules + lockfile; npm install; commit lockfile.
- tsconfig.json theo Tech Stack 2.1; thêm tsconfig.worker.json (outDir dist, include src/worker, src/server, src/lib).
- next.config.ts theo Tech Stack 2.2 (output: 'standalone', serverActions.bodySizeLimit).
- src/app/globals.css đúng như Design System 15; postcss.config.mjs với @tailwindcss/postcss.
- src/app/layout.tsx: nạp Be Vietnam Pro + JetBrains Mono theo Design System 3, <html lang="vi">, Toaster (sonner).
- npx shadcn@4.24.1 init rồi add đủ danh sách component ở Tech Stack 3.1; sửa các component để dùng token (không còn màu Tailwind thô).
- src/lib/utils.ts (cn()), src/lib/constants.ts (nhãn tiếng Việt cho enum — Backend Schema 1.1, Design System 7).
- Tạo cây thư mục Tech Stack 13 (kèm file index.ts rỗng nơi cần).
- .prettierrc, eslint.config.mjs theo Tech Stack 11 (kèm rule no-restricted-imports cho @/server/db).
- docker-compose.dev.yml: postgres:17-alpine (cổng 5432, volume), axllent/mailpit (SMTP 1025, web 8025). .env.example đủ biến Tech Stack 12; .env cho dev trỏ vào Mailpit.
- Trang / tạm hiển thị ô màu bg-primary và câu “Tiếng Việt có dấu: Ệ, Ỹ, Ẫ” để kiểm tra font.
- npm run build, npm run lint, npm run typecheck sạch.
| Checklist Phase 1 |
| ☐ npm run dev chạy, localhost:3000 hiển thị chữ tiếng Việt đúng font Be Vietnam Pro (kiểm tra DevTools) · ☐ build/lint/typecheck 0 lỗi · ☐ package.json không có ^/~ · ☐ lệnh grep Design System 14 không ra kết quả ngoài components/ui · ☐ docker compose -f docker-compose.dev.yml up -d chạy postgres + mailpit (http://localhost:8025) · ☐ cây thư mục khớp Tech Stack 13 |

## Phase 2 — Cơ sở dữ liệu
| PHASE 2 Cơ sở dữ liệu |
| Prisma schema · 16 migration · trigger · mã hóa trường nhạy cảm · seed |

| Handoff prompt Phase 2 |
| Bạn đang xây dựng Internal Employee. PHASE 2: Cơ sở dữ liệu. Viết prisma/schema.prisma tương đương chính xác DDL trong tab Backend Schema mục 2, tạo 16 migration theo mục 10 (phần Prisma không diễn tả được thì viết SQL trong migration --create-only), viết seed và mô-đun mã hóa. Tài liệu: Backend Schema (chính), Tech Stack 4. Chưa làm giao diện. DỪNG và hỏi nếu schema mơ hồ. |

Việc cần làm
- prisma.config.ts + schema.prisma (generator prisma-client, output src/generated/prisma); model PascalCase, @@map/@map snake_case; enum đúng tên Backend Schema 1.1.
- Bảng better-auth: chạy npx @better-auth/cli generate (sau khi có src/server/auth.ts tối thiểu), đổi tên bảng sang users, sessions, accounts, verifications, thêm cột tùy chỉnh Backend Schema 2.1.1.
- 16 migration theo Backend Schema 10. Migration SQL tùy chỉnh cho: extension + immutable_unaccent, generated column search_text, counts_toward_threshold, planned_minutes, mọi partial unique index, CHECK, exclusion constraint, trigger 6.1/6.2/6.9/6.10.
- src/server/db.ts theo Tech Stack 4.1.
- src/server/crypto.ts: encrypt(text), decrypt(bytes), hmac(text), last4(text), encryptFile(buffer) với AES-256-GCM (IV 12 byte ngẫu nhiên, lưu iv|tag|ciphertext), khóa từ DATA_ENCRYPTION_KEY. Unit test: mã hóa rồi giải mã ra đúng, đổi 1 byte ciphertext thì giải mã báo lỗi.
- src/server/rules/rule-set.ts: Zod ruleSetSchema (Backend Schema 6.3) + getRules(date).
- prisma/seed.ts theo Backend Schema 10 (danh mục, ca mặc định, rule_sets, 15 mẫu email, tài khoản ADMIN từ SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD); --test tạo dữ liệu mẫu.
- Script npm run db:reset = prisma migrate reset --force && npm run db:seed:test cho dev.
| Checklist Phase 2 |
| ☐ npx prisma migrate reset chạy sạch 16 migration · ☐ \dt trong psql có đủ 45 bảng (+ schema pgboss ở phase 4) · ☐ seed thường và seed test chạy không lỗi · ☐ UPDATE vào audit_logs bị từ chối · ☐ chèn 2 lượt trễ cùng nhân viên cùng ngày bị từ chối · ☐ sửa monthly_ratings của kỳ CLOSED bị từ chối · ☐ hai makeup_sessions chồng giờ của cùng người bị từ chối · ☐ npm test (crypto, rule-set) xanh |

## Phase 3 — Xác thực và phân quyền
| PHASE 3 Xác thực & phân quyền |
| better-auth · đăng nhập · kích hoạt · đặt lại mật khẩu · Actor · phạm vi đơn vị · người duyệt |

| Handoff prompt Phase 3 |
| Bạn đang xây dựng Internal Employee. PHASE 3: Xác thực và phân quyền. Cấu hình better-auth, làm các trang công khai /login /forgot-password /reset-password/[token] /activate/[token] và /account, xây getActor() và resolveApprover() đúng Backend Schema mục 4. Mail tạm gửi trực tiếp qua Nodemailer (phase 4 chuyển sang outbox). Tài liệu: Backend Schema 4–5, App Flow 3 + 9.4, Tech Stack 4.2, Design System. DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- src/server/auth.ts: better-auth + Prisma adapter, emailAndPassword (tắt sign-up, min 8 ký tự), phiên 8 giờ, rate limit, user.additionalFields; Microsoft Entra ID chỉ bật khi có biến môi trường và chỉ khớp email đã tồn tại.
- Khóa tài khoản 15 phút sau 5 lần sai (hook trước/sau sign-in cập nhật failed_login_count, locked_until); tài khoản is_active = false không đăng nhập được.
- src/app/api/auth/[...all]/route.ts; POST /api/auth/activate (token trong bảng verifications, hạn 7 ngày).
- getActor() (React.cache) + requireActor({ roles?, permissions? }) trả 403; managedUnitPaths; tự cộng MANAGER.
- resolveApprover(employeeId) theo Backend Schema 4.3 + unit test (nhân viên thường, trưởng đơn vị, đơn vị không có quản lý, gốc cây).
- src/proxy.ts (middleware của Next 16): chưa đăng nhập vào route trong (app) → /login?callbackUrl=; must_change_password → /account?force=1. callbackUrl chỉ nhận đường dẫn nội bộ.
- Trang /login, /forgot-password, /reset-password/[token], /activate/[token], /account theo App Flow 3 và 9.4.
- Trang tối thiểu /admin/users (danh sách + tạo tài khoản gắn nhân viên + gán vai trò/quyền có lý do + gửi lại kích hoạt) để tạo được người dùng thử.
- Trang /403 /404 /500.
| Checklist Phase 3 |
| ☐ Đăng nhập được bằng 5 tài khoản seed test (mỗi vai trò 1) · ☐ sai 5 lần bị khóa 15 phút · ☐ mail đặt lại mật khẩu và kích hoạt xuất hiện trong Mailpit, link chạy, dùng lại link lần 2 báo hết hạn · ☐ vào /admin/users bằng tài khoản EMPLOYEE → 403 · ☐ callbackUrl=https://evil.com bị bỏ qua · ☐ unit test resolveApprover xanh |

## Phase 4 — App shell và hạ tầng
| PHASE 4 App shell & hạ tầng |
| Sidebar · top bar · breadcrumb · thông báo · file · worker + pg-boss · email outbox · audit |

| Handoff prompt Phase 4 |
| Bạn đang xây dựng Internal Employee. PHASE 4: App shell và hạ tầng dùng chung. Làm navigation shell đúng App Flow 2 và Design System 5, hệ thống file (Tech Stack 5, Backend Schema 9), worker pg-boss (Tech Stack 9), email outbox + 15 mẫu React Email (Tech Stack 8), thông báo trong app và hàm ghi audit. Chưa làm trang nghiệp vụ. DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- Layout (app): sidebar theo vai trò (App Flow 2.1), top bar, breadcrumb, drawer mobile; các route trong Site map tạo trang rỗng có tiêu đề + breadcrumb để kiểm tra điều hướng.
- src/server/storage + POST /api/files + GET /api/files/[id] (kiểm tra magic bytes, giới hạn theo category, mã hóa category cccd, audit khi is_sensitive). Component FileDropzone.
- src/server/audit.ts: audit(actor, action, entity, before?, after?); IP lấy từ header x-forwarded-for do Nginx đặt.
- src/server/notify.ts: notify(userIds, {type, title, body, link}); /api/notifications; chuông + trang /notifications.
- src/server/email: enqueueEmail() (Tech Stack 8.1), 15 mẫu trong templates/*.tsx dùng khung chung (logo/tên đơn vị, đoạn intro từ email_templates, 1 nút, hạn chót, chân trang “Mail tự động, vui lòng không trả lời”).
- src/worker/index.ts: khởi động pg-boss, đăng ký queue send-email (rate limit, retry 1/5/30 phút) + purge; lịch cron để trống các queue chưa có handler. Heartbeat ghi mỗi phút để /api/health đọc.
- Chuyển mail của phase 3 sang enqueueEmail().
- Trang /admin/email-templates (sửa, xem trước, gửi thử) và /admin/email-outbox (lọc, gửi lại).
| Checklist Phase 4 |
| ☐ Sidebar hiện đúng mục cho từng vai trò (so với bảng App Flow 2.1) · ☐ drawer mobile hoạt động ở 360px · ☐ upload ảnh CCCD: file trên đĩa không mở được bằng trình xem ảnh (đã mã hóa), tải qua API ra ảnh đúng, có dòng audit · ☐ gọi enqueueEmail 2 lần cùng dedupeKey chỉ ra 1 mail trong Mailpit · ☐ tắt Mailpit → mail chuyển FAILED sau 3 lần, bật lại + “Gửi lại” thành công · ☐ /api/health báo worker sống |

## Phase 5 — Hồ sơ và đoàn thể
| PHASE 5 Hồ sơ & đoàn thể (M1, M2) |
| Cây đơn vị · nhân viên · hồ sơ của tôi · yêu cầu thay đổi · nhập Excel · đoàn thể · /welcome |

| Handoff prompt Phase 5 |
| Bạn đang xây dựng Internal Employee. PHASE 5: Module M1 Hồ sơ cá nhân và M2 Đoàn thể, cùng trang quản trị cây đơn vị. Làm đúng PRD 5.2–5.3 (FR-1.x, FR-2.x), App Flow 4 (Hồ sơ của tôi, /welcome) và 6 (danh sách, hồ sơ, duyệt thay đổi, nhập Excel, đoàn thể), chính sách truy cập Backend Schema 5. Mọi trường nhạy cảm đi qua crypto.ts. DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- /admin/org-units: cây, thêm/sửa/chuyển cha, gán quản lý.
- Service employees, identity, dependents, profileRequests, memberships với kiểm tra quyền theo Backend Schema 5 (kèm test tích hợp: MANAGER ngoài phạm vi → 403, HR không PII_VIEW thấy số đã che, không PARTY_VIEW không thấy Đảng).
- /employees (bộ lọc trên URL, xuất Excel), /employees/new, /employees/[id] 9 tab (tab Công tác/Thành tích/Xếp loại/Chấm công hiển thị rỗng đến phase tương ứng), “Cho nghỉ việc”.
- /me/profile + luồng đề nghị thay đổi (payload mã hóa) + /profile-requests (drawer so sánh) + mail kết quả.
- /employees/import: file mẫu, xem trước lỗi theo dòng, tạo mới/cập nhật, file lỗi tải về; nhập kèm tạo tài khoản + mail kích hoạt (tùy chọn “Gửi mail kích hoạt ngay”).
- /unions, /unions/[orgCode], tab Đoàn thể trong hồ sơ, thêm hàng loạt, kiểm tra giới tính HOIPN.
- /welcome theo App Flow 3.1.
- /api/employees/search + ô tìm Ctrl+K (Backend Schema 7).
| Checklist Phase 5 |
| ☐ Nhập file mẫu 200 nhân viên: dòng lỗi báo đúng số dòng và lý do · ☐ CCCD trùng bị chặn với thông điệp không lộ tên người kia · ☐ nhân viên sửa CCCD → HR duyệt → hồ sơ cập nhật + tab Lịch sử + mail · ☐ tìm “nguyen van” ra “Nguyễn Văn …” · ☐ MANAGER chỉ thấy nhân viên đơn vị mình và không thấy tab Giấy tờ/Thân nhân · ☐ chip ĐV chỉ hiện với PARTY_VIEW · ☐ màn /me/profile dùng tốt ở 360px |

## Phase 6 — Chấm công và đi trễ
| PHASE 6 Chấm công & đi trễ (M6) |
| Ca · ngày lễ · nghỉ phép · nhập file chấm công · tính trễ · mail giải trình · hộp việc · duyệt |

| Handoff prompt Phase 6 |
| Bạn đang xây dựng Internal Employee. PHASE 6: Chấm công và giải trình đi trễ — phần quan trọng nhất của v1. Viết logic thuần trong src/server/rules TRƯỚC (kèm unit test đủ các trường hợp biên ở Backend Schema 6.4), sau đó mới nối vào job và giao diện. Tài liệu: PRD 5.7 (FR-6.1–6.11), Backend Schema 6.4–6.5 + bảng 2.8–2.10, App Flow 4 (Giải trình, Bảng công), 5 (Hộp việc, Chấm công đơn vị), 5.1 (sơ đồ trạng thái), 6 (Nhập chấm công, Nghỉ có phép). DỪNG và hỏi nếu file chấm công mẫu trong docs/samples/ có định dạng tài liệu chưa lường trước. |

Việc cần làm
- rules/working-days.ts (addWorkingDays, isWorkingDay), rules/shift.ts (resolveShift), rules/late.ts (computeDay, minutesLate) + test đủ danh sách biên Backend Schema 6.4.
- rules/late-status.ts: máy trạng thái theo App Flow 5.1 (hàm transition(from, event) ném lỗi với chuyển không hợp lệ) + test.
- /admin/shifts, /admin/holidays, /attendance/leaves (tạo leave trùng ngày có lượt trễ PENDING → CANCELLED).
- src/server/excel/attendance.ts: đọc theo attendance_mappings (stream), chuẩn hóa giờ về Asia/Ho_Chi_Minh, trả dòng lỗi. Test với file trong docs/samples/.
- /attendance/imports (dialog ánh xạ + xem trước), /attendance/imports/[id] (poll trạng thái), job process-attendance-import (giao dịch theo lô 500 nhân viên, ghi stats), gán mã chấm công chưa khớp.
- Tạo lượt trễ + mail late-explanation-request + thông báo; tôn trọng lateTrackingStartDate.
- Job explanation-sweep (nhắc 1 lần, chuyển EXPIRED).
- /me/attendance, /me/late/[id] (mobile-first, giữ bản nháp trong sessionStorage), /inbox + drawer duyệt + duyệt hàng loạt (chống duyệt trùng bằng UPDATE … WHERE status='SUBMITTED'), /team/attendance, /attendance/late, “Chuyển người duyệt” cho HR.
- Khối “Việc cần làm” + thẻ số liệu trên dashboard nhân viên và quản lý.
- E2E đầu tiên: luồng 1–2 ở Tech Stack 10.2.
| Checklist Phase 6 |
| ☐ Unit test rules xanh, gồm 07:35:59 không trễ / 07:36:00 trễ 6 phút · ☐ nhập file mẫu thật của đơn vị thành công, số lượt trễ khớp đếm tay trên 10 nhân viên · ☐ nhập lại cùng file: 0 bản ghi mới, 0 mail mới · ☐ mail giải trình trong Mailpit có đúng ngày, số phút, hạn (bỏ qua cuối tuần/ngày lễ) · ☐ bấm link trong mail khi chưa đăng nhập → đăng nhập → về đúng trang giải trình · ☐ giả lập đồng hồ qua hạn → EXPIRED · ☐ nghỉ phép nhập sau → lượt trễ CANCELLED · ☐ nhập 1 tháng của 2.000 nhân viên seed < 2 phút |

## Phase 7 — Công bù và cảnh báo
| PHASE 7 Công bù & cảnh báo (M7, M6.3) |
| Đăng ký công bù kèm kế hoạch · duyệt · đối chiếu · ngưỡng cảnh báo 3 mức |

| Handoff prompt Phase 7 |
| Bạn đang xây dựng Internal Employee. PHASE 7: Công bù và cảnh báo đi trễ quá nhiều. Logic thuần + unit test trước. Tài liệu: PRD 5.7.3 và 5.8 (FR-6.12–6.13, FR-7.x), Backend Schema 2.11 + 6.6 + 6.8, App Flow 4 (Đăng ký công bù), 5 (Hộp việc, Cảnh báo), 5.1 (trạng thái MAKEUP_PENDING, MADE_UP). DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- rules/warnings.ts (evaluateWarningLevels) và rules/makeup.ts (validateMakeupPlan, reconcileSession, requestOutcome) + test (bù đủ, bù thiếu, không punch, punch tràn ngoài khung, nhiều buổi).
- Service + job evaluate-late-warnings (gọi sau mọi chuyển trạng thái lượt trễ), mail late-warning 3 nội dung theo mức.
- /me/makeup, /me/makeup/new (2 bước, file kế hoạch bắt buộc, chặn tổng phút thiếu, chặn trùng ca), /me/makeup/[id] (sửa khi NEEDS_INFO, hủy khi PENDING).
- Duyệt công bù trong /inbox (Duyệt / Yêu cầu bổ sung / Từ chối; xác nhận bù thiếu).
- Job reconcile-makeup sau nhập chấm công + quét trong daily-alerts; dừng/khôi phục hạn giải trình bằng paused_remaining.
- /team/warnings; badge cảnh báo trên hồ sơ và bảng công đơn vị.
- E2E: luồng 3–4 ở Tech Stack 10.2.
| Checklist Phase 7 |
| ☐ 3 lượt không chấp nhận → đúng 1 mail mức 1 (NV + CC quản lý) · ☐ lượt thứ 5 → mail mức 2 tới HR · ☐ mức 2 hai tháng liền → mức 3 tới LEADER · ☐ đăng ký công bù không có file bị chặn · ☐ bù đủ giờ → lượt trễ MADE_UP và không còn tính ngưỡng · ☐ công bù bị từ chối → lượt trễ về trạng thái cũ (hoặc EXPIRED nếu đã qua hạn) · ☐ hai buổi bù chồng giờ bị báo lỗi thân thiện (không lộ lỗi SQL) |

## Phase 8 — Xếp loại tháng
| PHASE 8 Xếp loại A/B/C (M5) |
| Mở kỳ · gợi ý · bảng xếp loại · nộp · nhắc hạn · chốt / mở lại · xuất Excel |

| Handoff prompt Phase 8 |
| Bạn đang xây dựng Internal Employee. PHASE 8: Xếp loại nhân sự theo tháng. Hoàn thành phase này là hoàn thành vòng lặp tháng — chỉ số chính của PRD. Tài liệu: PRD 5.6 (FR-5.x), Backend Schema 2.7 + 6.7 + 6.9, App Flow 5 (Bảng xếp loại) và 6 (Chốt kỳ), Design System 6.7. DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- rules/rating.ts (suggestGrade) + test mọi quy tắc và thứ tự ưu tiên.
- Job open-rating-period (ngày 1, 00:05) tạo kỳ + dòng cho từng nhân viên + mail rating-period-open; job rating-reminders (ngày 3, 5).
- Tính lại suggested_grade khi lượt trễ của tháng đổi trạng thái lúc kỳ còn OPEN.
- /ratings, /ratings/[yyyy-mm] cho MANAGER/LEADER: bộ chọn A/B/C, phím tắt, lưu tự động, nhận xét bắt buộc khi C hoặc khác gợi ý, tooltip lý do gợi ý, cảnh báo trần tỷ lệ A, “Áp gợi ý”, “Nộp xếp loại”.
- Chế độ HR: nhóm theo bộ phận, trạng thái nộp, “Nhắc ngay”, “Chốt kỳ” / “Chốt dù còn thiếu” / “Mở lại kỳ”, “Chuyển người xếp loại”.
- Mail rating-published khi chốt; tab Xếp loại trong hồ sơ (lưới 12 tháng); thẻ xếp loại trên dashboard nhân viên.
- Xuất Excel bảng xếp loại (theo mẫu đơn vị nếu đã có, ngược lại mẫu mặc định).
- E2E: luồng 5 ở Tech Stack 10.2.
| Checklist Phase 8 |
| ☐ Chạy tay job mở kỳ: mỗi nhân viên đúng 1 dòng, người xếp loại đúng (trưởng bộ phận do LEADER xếp) · ☐ gợi ý khớp quy tắc với dữ liệu seed · ☐ chọn C không nhận xét → không nộp được · ☐ chốt kỳ → mọi sửa đổi bị chặn cả ở CSDL · ☐ nhân viên chỉ thấy kết quả sau khi chốt · ☐ toàn bộ vòng lặp: nhập công → giải trình → duyệt → xếp loại → chốt chạy được trên dữ liệu seed mà không chỉnh tay CSDL |

## Phase 9 — Công tác nước ngoài và khen thưởng
| PHASE 9 Công tác & khen thưởng (M3, M4) |
| Hộ chiếu · chuyến công tác · báo cáo sau chuyến · quyết định khen thưởng · gợi ý đủ điều kiện |

| Handoff prompt Phase 9 |
| Bạn đang xây dựng Internal Employee. PHASE 9: M3 Công tác nước ngoài và M4 Thi đua khen thưởng. Tài liệu: PRD 5.4–5.5 (FR-3.x, FR-4.x), Backend Schema 2.5–2.6 + 6.11, App Flow 4 (Công tác của tôi) và 6 (Công tác, Khen thưởng). Danh hiệu Gia đình Tân Cảng chưa có tiêu chí gợi ý: chỉ nhập tay. DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- rules/trips.ts (cảnh báo hộ chiếu < 6 tháng tính từ ngày về, trùng lịch, trạng thái theo ngày) và rules/awards.ts (checkEligibility) + test.
- Hộ chiếu trong tab Giấy tờ của hồ sơ (số mã hóa, hiển thị 4 số cuối).
- /trips, /trips/new, /trips/[id]; thêm người đi có cảnh báo tức thì; cờ Đảng viên chỉ với PARTY_VIEW.
- daily-alerts chuyển trạng thái chuyến (PLANNED → ONGOING → RETURNED), mail trip-report-due; ngày công tác thành day_type = TRIP (tính lại attendance_days của những ngày đó khi tạo/sửa chuyến; lượt trễ PENDING rơi vào ngày công tác → CANCELLED).
- /me/trips + nộp báo cáo; chuyến → REPORTED khi mọi người đã nộp.
- /awards, /awards/new (một quyết định nhiều người, dán mã NV, từ Excel), /awards/eligibility + xuất danh sách đề cử; tab Thành tích và Công tác trong hồ sơ.
| Checklist Phase 9 |
| ☐ Tạo chuyến với người có hộ chiếu còn 5 tháng → cảnh báo · ☐ dashboard “Đang ở nước ngoài hôm nay” đúng · ☐ ngày công tác không sinh lượt trễ · ☐ quá 15 ngày chưa nộp báo cáo → HR nhận mail · ☐ nhập trùng danh hiệu cùng đợt bị báo · ☐ gợi ý KT 6 tháng và LĐTT khớp dữ liệu xếp loại seed; CSTĐ yêu cầu LĐTT cùng năm |

## Phase 10 — Báo cáo và quản trị
| PHASE 10 Báo cáo & quản trị (M8, M9) |
| Dashboard theo vai trò · trung tâm xuất Excel · quy tắc · danh mục · nhật ký |

| Handoff prompt Phase 10 |
| Bạn đang xây dựng Internal Employee. PHASE 10: Hoàn thiện dashboard theo vai trò, báo cáo xuất Excel và các trang quản trị còn lại. Tài liệu: PRD 5.9–5.10 (FR-8.x, FR-9.x), App Flow 4–8 (dashboard từng vai trò, bảng Quản trị), Backend Schema 6.3 + 8.1, Design System 8. Đọc skill dataviz trước khi vẽ biểu đồ nếu có. DỪNG và hỏi nếu thiếu thông tin. |

Việc cần làm
- Dashboard HR và LEADER đầy đủ (thẻ, danh sách cần chú ý, 3 biểu đồ Design System 8 + “Xem bảng số liệu”).
- /reports + /api/exports/[report] cho 8 báo cáo; mọi lần xuất ghi audit; trường nhạy cảm chỉ xuất khi có PII_VIEW/PARTY_VIEW.
- /admin/rules: form theo ruleSetSchema, lưu thành phiên bản mới có ngày hiệu lực, xem lịch sử phiên bản.
- /admin/catalogs (5 tab), /admin/audit-log (lọc, xuất CSV), hoàn thiện /admin/users (quyền phụ trách tổ chức), /admin/shifts gán theo đơn vị/cá nhân.
- daily-hr-digest và các cảnh báo còn lại trong daily-alerts (CCCD sắp hết hạn, Đoàn viên 30 tuổi, Đảng viên dự bị > 12 tháng); job purge.
| Checklist Phase 10 |
| ☐ Mọi route trong App Flow 1 mở được với đúng vai trò, sai vai trò → 403 · ☐ 8 file Excel mở được bằng Excel, tiếng Việt không lỗi font, số định dạng vi-VN · ☐ đổi ngưỡng mức 1 từ 3 lên 4 có hiệu lực từ ngày chọn, không ảnh hưởng tháng cũ · ☐ nhật ký ghi đủ hành động ở App Flow 9.3 |

## Phase 11 — Hoàn thiện và kiểm thử
| PHASE 11 Hoàn thiện & kiểm thử |
| Lỗi/rỗng · mobile · tiếp cận · bộ E2E · kiểm thử phân quyền · hiệu năng |

| Handoff prompt Phase 11 |
| Bạn đang xây dựng Internal Employee. PHASE 11: Rà soát và kiểm thử toàn bộ trước khi triển khai. Không thêm tính năng mới. Tài liệu: App Flow 10, Design System 1 + 13, PRD 9, Tech Stack 10. Ghi mọi lỗi tìm được vào docs/qa-phase11.md kèm cách sửa. |

Việc cần làm
- Đối chiếu từng dòng App Flow 10.2 và 10.3 với giao diện; bổ sung chỗ thiếu.
- Kiểm tra mọi màn EMPLOYEE ở 360px và mọi màn HR ở 1280px; sửa tràn ngang.
- Tiếp cận: điều hướng toàn bộ bằng bàn phím, nhãn aria-*, kiểm tra bằng axe (@axe-core/playwright — ghi vào Tech Stack trước khi cài).
- Bộ E2E đủ 8 luồng Tech Stack 10.2 + test phân quyền cho mọi dòng Backend Schema 5.
- Rà soát bảo mật: không có dữ liệu nhạy cảm trong log, URL, toast, mail; mọi Server Action gọi getActor(); header bảo mật (CSP, X-Frame-Options) trong next.config.ts.
- Seed hiệu năng 2.000 nhân viên + 12 tháng chấm công; đo các mục tiêu PRD 9.
| Checklist Phase 11 |
| ☐ npm test và npm run test:e2e xanh · ☐ axe không có lỗi mức serious/critical · ☐ mọi mục tiêu hiệu năng PRD 9 đạt trên seed 2.000 người · ☐ docs/qa-phase11.md không còn lỗi mở |

## Phase 12 — Triển khai
| PHASE 12 Triển khai |
| Docker image · Compose production · Nginx TLS · sao lưu · chuyển đổi dữ liệu · thí điểm · đưa vào sử dụng |

| Handoff prompt Phase 12 |
| Bạn đang xây dựng Internal Employee. PHASE 12: Đóng gói và triển khai lên máy chủ nội bộ. Tài liệu: Tech Stack 15 (Docker Compose), PRD 8 (kế hoạch đưa vào sử dụng). Viết Dockerfile, compose, cấu hình Nginx, script sao lưu/khôi phục và docs/runbook.md. Các bước ghi MANUAL do cán bộ CNTT của đơn vị làm. |

Việc cần làm
- docker/Dockerfile nhiều stage (deps → build → runner node:24-alpine, user không phải root, TZ=Asia/Ho_Chi_Minh); cùng image cho web và worker.
- docker-compose.prod.yml theo Tech Stack 15; docker/nginx.conf (TLS, client_max_body_size 12m, X-Forwarded-For, gzip).
- scripts/backup.sh (pg_dump + nén thư mục files + mã hóa + giữ 30 bản) và scripts/restore.sh; thử khôi phục trên máy staging.
- MANUAL: chuẩn bị máy chủ (Linux, Docker), DNS nội bộ, chứng chỉ TLS, tài khoản SMTP, tạo .env.production (quyền 600), sao lưu DATA_ENCRYPTION_KEY ngoại tuyến ở 2 nơi.
- Triển khai staging với dữ liệu thật đã che → HR nghiệm thu.
- Chuyển đổi dữ liệu (PRD 8.2 bước 1): nhập hồ sơ, đoàn thể, khen thưởng từ Excel; HR đối soát số lượng.
- Thí điểm 1 tháng với 1–2 bộ phận (lateTrackingStartDate = ngày bắt đầu thí điểm), đo baseline chỉ số chính.
- Đưa vào sử dụng toàn đơn vị: gửi mail kích hoạt theo đợt (tối đa 300 người/đợt), tài liệu hướng dẫn 1 trang cho mỗi vai trò.
- docs/runbook.md: khởi động/dừng, cập nhật phiên bản, xem log, gửi lại mail lỗi, khôi phục sao lưu, xử lý sự cố lộ lọt dữ liệu (đầu mối, thời hạn thông báo theo Luật BVDLCN).
| Checklist Phase 12 |
| ☐ https://<tên miền nội bộ> mở được với chứng chỉ hợp lệ · ☐ /api/health OK, worker sống sau khi khởi động lại máy · ☐ mail thật tới hộp thư công ty (không vào spam) · ☐ bản sao lưu đêm đầu tồn tại và khôi phục thử thành công · ☐ vòng lặp tháng thí điểm hoàn tất, đo được thời gian chốt tháng · ☐ runbook được CNTT đọc và xác nhận |

— Hết tài liệu —