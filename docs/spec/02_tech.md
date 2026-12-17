# Internal Employee — Tech Stack
| Internal Employee (IE) |
| Tech Stack Document |
| Mọi dependency khóa đúng một phiên bản. Tài liệu đầu vào cho Claude Code. |
| Version 1.0 | Tháng 12/2026 | Audience: Claude Code |

Phiên bản dưới đây lấy từ npm registry ngày 17/12/2026 (tag latest, trừ khi ghi rõ lý do chọn bản khác).
| Quyết định | Lựa chọn |
| Kiến trúc | Monolith Next.js (web + API) + 1 tiến trình worker Node.js dùng chung code. Không microservice. |
| Đăng nhập | better-auth 1.7.30 — ổn định, có sẵn email/mật khẩu, khóa tài khoản, Microsoft Entra ID, adapter Prisma. Không dùng next-auth v5 vì vẫn đang beta. |
| ORM | Prisma 7.10.1 + driver adapter pg. Không dùng Prisma 8 vì đang RC. |
| TypeScript | 6.0.3 — bản cao nhất mà eslint-config-next 16.5.2 hỗ trợ (<6.1). Không dùng TS 7. |
| Hàng đợi job | pg-boss trên chính PostgreSQL — không thêm Redis. |
| Lưu file | Ổ đĩa của server (Docker volume) qua lớp storage trừu tượng; tải file qua API kiểm tra quyền. Không dùng MinIO vì bản cộng đồng đã ngừng phát hành image Docker. |
| Excel | ExcelJS — đọc file máy chấm công và xuất báo cáo có định dạng. |
| UI | Tailwind CSS 4 + shadcn/ui. Không dùng CSS Modules. |
| Form | react-hook-form + Zod 4; cùng một schema Zod validate cả client và server. |
| Ngày giờ | date-fns + @date-fns/tz; mọi phép tính giờ theo Asia/Ho_Chi_Minh. |
| Kiểm thử | Vitest cho logic nghiệp vụ (tính trễ, ngưỡng, gợi ý xếp loại) + Playwright cho E2E. |
| Triển khai | Docker Compose trên máy chủ nội bộ: web, worker, postgres, nginx. |

## 1. Tổng quan nền tảng
Tài liệu này liệt kê mọi dependency của Internal Employee, khóa đúng phiên bản, không dùng khoảng phiên bản. Claude Code phải cài đúng các phiên bản này để build tái lập được.
| Lệnh cài đặt |
| Tạo file .npmrc có dòng save-exact=true trước khi cài bất kỳ package nào. Sau lần cài đầu, luôn dùng npm ci (không dùng npm install) và commit package-lock.json. |

| Thành phần | Lựa chọn |
| Runtime | Node.js 24 LTS (pg-boss yêu cầu ≥ 22.12) |
| Framework | Next.js 16.5.2 — App Router |
| Ngôn ngữ | TypeScript 6.0.3 — strict mode |
| CSDL | PostgreSQL 17 (Docker image postgres:17-alpine) |
| ORM | Prisma 7.10.1 + @prisma/adapter-pg |
| Đăng nhập | better-auth 1.7.30 |
| Lưu file | Docker volume /data/files, truy cập qua module src/server/storage |
| Email | Nodemailer 10 qua SMTP của đơn vị (mail server nội bộ hoặc Microsoft 365) |
| Job nền | pg-boss 12 trong tiến trình worker riêng |
| Excel | ExcelJS 4.4.0 |
| Kiểm thử | Vitest + Playwright |
| Triển khai | Docker Compose + Nginx (TLS) trên máy chủ nội bộ |

## 2. Framework lõi
| Framework, runtime, ngôn ngữ |
| Next.js · React · TypeScript · Node.js |

| Package | Phiên bản | Mục đích | Quyết định |
| next | 16.5.2 | App Router, Server Components, Route Handlers, Server Actions | Bản latest; output standalone để đóng gói Docker |
| react | 19.3.1 | Runtime UI | Peer dependency của Next 16 |
| react-dom | 19.3.1 | DOM renderer | Phải khớp đúng phiên bản react |
| typescript | 6.0.3 | Kiểu tĩnh | Giới hạn bởi eslint-config-next (<6.1) |
| @types/node | 26.6.12 | Type cho Node.js | Dev dependency |
| @types/react | 19.3.4 | Type cho React | Dev dependency |
| @types/react-dom | 19.3.0 | Type cho React DOM | Dev dependency |
| tsx | 4.23.16 | Chạy worker TypeScript trực tiếp | Dùng cho npm run worker và script seed |

### 2.1 Cấu hình TypeScript
Claude Code phải dùng các thiết lập tsconfig.json sau, không được nới lỏng.
| Tùy chọn | Giá trị | Lý do |
| strict | true | Bật mọi kiểm tra kiểu nghiêm ngặt |
| noUncheckedIndexedAccess | true | Tránh lỗi truy cập phần tử mảng không tồn tại |
| noImplicitOverride | true | Bắt buộc từ khóa override |
| moduleResolution | bundler | Yêu cầu của Next.js App Router |
| paths | @/* → ./src/* | Import gọn, khớp quy ước shadcn/ui |

### 2.2 Cấu hình Next.js
- output: 'standalone' trong next.config.ts — image Docker chỉ chứa phần cần chạy.
- serverActions.bodySizeLimit: '12mb' — đủ cho file kế hoạch công bù 10 MB và file chấm công.
- Không dùng Edge runtime; mọi route chạy Node.js runtime (cần Prisma, ExcelJS, Nodemailer).
- Đặt TZ=Asia/Ho_Chi_Minh trong container, nhưng code không được dựa vào TZ của máy: luôn dùng @date-fns/tz.
## 3. Styling
| Tailwind CSS 4 + shadcn/ui |
| CSS utility-first · Radix UI primitives · Component dạng mã nguồn copy vào dự án |

| Package | Phiên bản | Mục đích | Quyết định |
| tailwindcss | 4.3.5 | CSS utility-first | Chỉ dùng Tailwind; token khai báo bằng @theme trong globals.css (Tailwind 4 không cần tailwind.config.js) |
| @tailwindcss/postcss | 4.3.5 | Plugin PostCSS của Tailwind 4 | Thay cho autoprefixer + cấu hình cũ |
| postcss | 8.5.35 | Pipeline xử lý CSS | Bắt buộc với Next.js |
| tailwind-merge | 3.7.3 | Gộp class Tailwind không xung đột | Dùng trong cn() |
| clsx | 2.1.1 | Ghép class có điều kiện | Dùng trong cn() |
| class-variance-authority | 0.7.1 | Quản lý biến thể component | Dependency lõi của shadcn/ui |
| tw-animate-css | 1.5.0 | Animation cho shadcn/ui trên Tailwind 4 | Thay tailwindcss-animate cũ |

### 3.1 shadcn/ui
shadcn/ui không phải package npm mà là CLI copy mã nguồn component vào src/components/ui/. Component là code của dự án, được sửa tự do.
| Lệnh khởi tạo shadcn/ui |
| npx shadcn@4.24.1 init (chọn style new-york, base color neutral, CSS variables). Sau đó: npx shadcn@4.24.1 add button badge input textarea label select checkbox radio-group dialog sheet popover tooltip table tabs dropdown-menu card separator skeleton avatar calendar form sonner alert breadcrumb pagination command |

Component bắt buộc cho ứng dụng:
- button, badge, input, textarea, label, select, checkbox, radio-group, form
- dialog (xác nhận, form nhanh), sheet (drawer duyệt giải trình), popover, tooltip
- table (khung cho TanStack Table), pagination, tabs (trang hồ sơ nhân viên)
- calendar + popover (chọn ngày), command (ô tìm nhân viên)
- sonner (toast), alert (cảnh báo trong trang), dropdown-menu, card, separator, skeleton, avatar, breadcrumb
### 3.2 Hàm cn()
Tạo tại src/lib/utils.ts:
```
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```
### 3.3 Icon
| Package | Phiên bản | Mục đích | Quyết định |
| lucide-react | 1.93.0 | Bộ icon SVG | Bộ icon duy nhất; import từng icon để tree-shake |

## 4. Cơ sở dữ liệu và xác thực
| PostgreSQL 17 · Prisma 7 · better-auth |
| Một CSDL duy nhất cho dữ liệu nghiệp vụ, phiên đăng nhập và hàng đợi job |

| Package | Phiên bản | Mục đích | Quyết định |
| prisma | 7.10.1 | CLI: migration, generate | Không dùng 8.0.0-rc |
| @prisma/client | 7.10.1 | Prisma Client | Phải khớp phiên bản CLI |
| @prisma/adapter-pg | 7.10.1 | Driver adapter cho Prisma 7 | Prisma 7 bắt buộc driver adapter |
| pg | 8.23.1 | Driver PostgreSQL | Dùng chung cho Prisma adapter và pg-boss |
| @types/pg | 8.23.1 | Type cho pg | Dev dependency |
| better-auth | 1.7.30 | Đăng nhập email/mật khẩu, phiên, đặt lại mật khẩu, SSO Microsoft | Ổn định, adapter Prisma có sẵn (better-auth/adapters/prisma) |

### 4.1 Khởi tạo Prisma Client
Một instance dùng chung tại src/server/db.ts, cache trên globalThis khi dev để tránh tạo nhiều kết nối khi hot-reload:
```
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/generated/prisma/client'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const g = globalThis as unknown as { prisma?: PrismaClient }
export const db = g.prisma ?? new PrismaClient({ adapter })
if (process.env.NODE_ENV !== 'production') g.prisma = db
```
### 4.2 better-auth
- Cấu hình tại src/server/auth.ts: emailAndPassword (tắt tự đăng ký: disableSignUp: true), session.expiresIn = 8h, rate limit đăng nhập, plugin admin để HR/ADMIN tạo tài khoản.
- Bảng user, session, account, verification do better-auth sinh (npx @better-auth/cli generate) rồi gộp vào schema.prisma. Bảng user liên kết 1–1 với employees qua employee_id.
- SSO Microsoft Entra ID chỉ bật khi có biến MS_ENTRA_CLIENT_ID; tài khoản SSO phải khớp email đã tồn tại, không tự tạo mới.
- Mật khẩu băm bằng scrypt (mặc định của better-auth); tối thiểu 8 ký tự.
| Quy tắc phân quyền |
| Mọi truy vấn dữ liệu nghiệp vụ đi qua lớp src/server/services/*, nhận actor (user + vai trò + phạm vi đơn vị) và tự thêm điều kiện lọc. Không gọi db trực tiếp từ page, component hay route handler. Chi tiết chính sách ở tab Backend Schema mục 5. |

### 4.3 Migration
- Mọi thay đổi schema qua npx prisma migrate dev --name <ten>; không sửa CSDL bằng tay.
- Trigger, hàm SQL, index đặc biệt (GIN cho tìm kiếm, partial unique) viết trong migration SQL tùy chỉnh (--create-only rồi sửa file).
- Production chạy npx prisma migrate deploy khi container web khởi động.
## 5. File và Excel
| ExcelJS · lưu file trên ổ đĩa |
| Nhập file máy chấm công, nhập hồ sơ hàng loạt, xuất báo cáo; lưu ảnh CCCD, quyết định, kế hoạch công bù |

| Package | Phiên bản | Mục đích | Quyết định |
| exceljs | 4.4.0 | Đọc/ghi .xlsx, đọc .csv | Đọc dạng stream cho file lớn; ghi có định dạng (in đậm header, độ rộng cột, freeze pane) cho báo cáo nộp cấp trên |

### 5.1 Lưu file
- Module src/server/storage/index.ts có 3 hàm: put(key, buffer, mime), getStream(key), remove(key). Bản v1 ghi vào thư mục FILE_STORAGE_DIR (Docker volume). Code nghiệp vụ không được đọc/ghi đĩa trực tiếp, để sau này đổi sang S3-compatible mà không sửa nghiệp vụ.
- Key file: {category}/{yyyy}/{mm}/{uuid}.{ext} — không dùng tên gốc (tránh lộ thông tin, tránh path traversal). Tên gốc lưu trong bảng files.
- Tải file qua GET /api/files/[id]: kiểm tra quyền theo thực thể sở hữu file, ghi audit nếu là file nhạy cảm (ảnh CCCD), trả header Content-Disposition.
- Ảnh CCCD mã hóa AES-256-GCM trước khi ghi đĩa (dùng node:crypto, không cần thư viện).
### 5.2 Ràng buộc upload
| Loại | Định dạng | Giới hạn |
| File chấm công | .xlsx, .xls, .csv | 10 MB |
| File nhập hồ sơ / khen thưởng hàng loạt | .xlsx (theo mẫu tải từ hệ thống) | 5 MB |
| Ảnh CCCD, minh chứng giải trình | .jpg, .png, .pdf | 5 MB |
| Kế hoạch công bù, quyết định, báo cáo công tác | .pdf, .docx, .xlsx | 10 MB |

Kiểm tra ở cả client (trước khi gửi) và server (theo magic bytes, không tin phần mở rộng). .xls cũ không đọc được bằng ExcelJS: báo lỗi rõ “Vui lòng lưu lại file dưới dạng .xlsx hoặc .csv”.
## 6. Lấy dữ liệu và quản lý state
| Server Components · TanStack Query · react-hook-form + Zod · nuqs |
| Trang đọc dữ liệu bằng Server Components; ghi bằng Server Actions; TanStack Query chỉ cho phần cần làm mới phía client |

| Package | Phiên bản | Mục đích | Quyết định |
| @tanstack/react-query | 5.108.7 | Cache/poll dữ liệu phía client | Chỉ dùng cho: chuông thông báo, trạng thái lô nhập chấm công (poll 3 giây), ô tìm nhân viên |
| @tanstack/react-query-devtools | 5.108.7 | Xem cache khi dev | Dev dependency |
| react-hook-form | 7.93.0 | State form | Form hồ sơ nhiều trường cần hiệu năng |
| @hookform/resolvers | 7.0.21 | Nối Zod vào react-hook-form | Hỗ trợ Zod 4 |
| zod | 4.6.7 | Validate + suy ra type | Một schema dùng cho form, Server Action, Route Handler |
| nuqs | 2.10.3 | State bộ lọc trên URL | Bộ lọc danh sách (đơn vị, đoàn thể, tháng) chia sẻ được qua link |

### 6.1 Quy ước
- Trang danh sách là Server Component, đọc searchParams → gọi service → render bảng. Không fetch API nội bộ từ Server Component.
- Thao tác ghi (lưu hồ sơ, duyệt, xếp loại) dùng Server Actions trong src/server/actions/*, trả { ok: true, data } | { ok: false, error, fieldErrors }; client hiển thị toast + revalidatePath.
- Không dùng Zustand hay Redux: state UI cục bộ dùng useState, state bộ lọc dùng URL (nuqs).
- Schema Zod nằm trong src/lib/schemas/, export cả schema và type: export type LateExplanationInput = z.infer<typeof lateExplanationSchema>.
- Thông báo lỗi Zod bằng tiếng Việt (cấu hình z.config với bản địa phương hóa hoặc message tự viết trong từng schema).
## 7. Component UI và tương tác
| TanStack Table · Sonner · Recharts · date-fns |
| Bảng dữ liệu · Toast · Biểu đồ dashboard · Ngày giờ |

| Package | Phiên bản | Mục đích | Quyết định |
| @tanstack/react-table | 9.3.1 | Engine bảng headless: sắp xếp, chọn nhiều dòng | Render vào shadcn/ui Table; phân trang và lọc phía server |
| sonner | 2.0.8 | Toast | Theo khuyến nghị của shadcn/ui |
| recharts | 3.11.3 | Biểu đồ dashboard | Tỷ lệ A/B/C, xu hướng đi trễ theo tháng; dùng qua component chart của shadcn/ui |
| date-fns | 4.4.0 | Định dạng, cộng trừ ngày | Thư viện ngày giờ duy nhất; locale vi |
| @date-fns/tz | 1.5.0 | Múi giờ | TZDate với Asia/Ho_Chi_Minh cho mọi phép tính giờ vào, hạn giải trình |

### 7.1 Bảng dữ liệu
Component chung DataTable<TData> trong src/components/data-table/: cột khai báo bằng ColumnDef<TData>, phân trang và sắp xếp đồng bộ với URL qua nuqs, chọn nhiều dòng cho thao tác hàng loạt (duyệt giải trình, áp gợi ý xếp loại). Mặc định 25 dòng/trang.
### 7.2 Ngày giờ
| Quy tắc múi giờ |
| CSDL lưu thời điểm bằng timestamptz (UTC) và ngày làm việc bằng date. Mọi phép tính “trễ bao nhiêu phút”, “hạn 2 ngày làm việc”, “ngày 1 hằng tháng” phải quy đổi sang Asia/Ho_Chi_Minh bằng @date-fns/tz. Hiển thị dd/MM/yyyy và HH:mm. |

## 8. Email
| Nodemailer + React Email |
| Gửi qua SMTP của đơn vị · mẫu email viết bằng React, nội dung chỉnh được từ trang quản trị |

| Package | Phiên bản | Mục đích | Quyết định |
| nodemailer | 10.6.7 | Gửi mail qua SMTP | Chạy trong worker, không gửi trực tiếp từ request web |
| @types/nodemailer | 8.0.2 | Type | Dev dependency |
| @react-email/components | 1.0.12 | Khối dựng email (Html, Button, Section…) | Khung layout email cố định, tương thích Outlook |
| @react-email/render | 2.3.2 | Render React → HTML | Render trong worker trước khi gửi |

### 8.1 Cơ chế gửi
- Nghiệp vụ không gọi Nodemailer. Nó gọi enqueueEmail({ template, to, cc, data, dedupeKey }) → ghi một dòng email_outbox + đẩy job send-email.
- dedupeKey là unique (vd. late-request:{late_incident_id}, warning:{employee_id}:{yyyy-mm}:L2). Ghi trùng bị bỏ qua — đây là cơ chế đảm bảo “mỗi lượt trễ chỉ gửi 1 mail” của PRD.
- Tiêu đề và đoạn nội dung chính lấy từ bảng email_templates (ADMIN sửa được, có biến {{ho_ten}}…); khung HTML, logo, nút bấm là component React cố định.
- Giới hạn tốc độ EMAIL_RATE_PER_MINUTE (mặc định 30); lỗi SMTP retry 3 lần (1, 5, 30 phút), sau đó trạng thái failed, ADMIN gửi lại thủ công.
- Môi trường dev dùng Mailpit (container) để xem mail, không gửi ra ngoài.
### 8.2 Mẫu email bắt buộc
| File mẫu | Kích hoạt | Người nhận |
| account-activation.tsx | HR/ADMIN tạo tài khoản | Nhân viên |
| password-reset.tsx | Yêu cầu đặt lại mật khẩu | Người dùng |
| late-explanation-request.tsx | Phát hiện lượt đi trễ | Nhân viên |
| late-explanation-reminder.tsx | Sau 1 ngày làm việc chưa giải trình | Nhân viên |
| late-explanation-submitted.tsx | Nhân viên gửi giải trình | Quản lý trực tiếp |
| late-explanation-decision.tsx | Quản lý duyệt/từ chối | Nhân viên |
| late-warning.tsx | Đạt ngưỡng mức 1/2/3 (nội dung theo mức) | NV + quản lý; + HR (mức 2); + HR, LEADER (mức 3) |
| makeup-request-submitted.tsx | Nhân viên đăng ký công bù | Quản lý trực tiếp |
| makeup-request-decision.tsx | Duyệt / từ chối / yêu cầu bổ sung / kết quả đối chiếu | Nhân viên |
| rating-period-open.tsx | Mở kỳ xếp loại (ngày 1) | Quản lý, LEADER |
| rating-reminder.tsx | Ngày 3 và ngày 5, bộ phận chưa nộp | Quản lý còn thiếu |
| rating-published.tsx | HR chốt kỳ | Nhân viên |
| profile-change-decision.tsx | HR duyệt/từ chối thay đổi hồ sơ | Nhân viên |
| trip-report-due.tsx | Chuyến công tác kết thúc / quá hạn báo cáo | Người đi; HR khi quá hạn |
| daily-hr-digest.tsx | 07:00 hằng ngày nếu có mục cần xử lý | HR: CCCD/hộ chiếu sắp hết hạn, Đoàn viên đủ 30 tuổi, yêu cầu chờ duyệt |

## 9. Job nền
| pg-boss + worker Node.js |
| Hàng đợi và lịch cron chạy trên PostgreSQL · không Redis · không dịch vụ ngoài |

| Package | Phiên bản | Mục đích | Quyết định |
| pg-boss | 12.42.1 | Hàng đợi job, retry, cron có múi giờ | Schema riêng pgboss trong cùng CSDL |

### 9.1 Mô hình xử lý
- Tiến trình worker (src/worker/index.ts, chạy bằng tsx khi dev, build bằng tsc khi production) đăng ký handler cho từng queue. Web chỉ send() job.
- Handler phải idempotent: chạy lại cùng input không tạo thêm lượt trễ, mail hay cảnh báo (dựa vào unique constraint, xem Backend Schema).
- Nhập chấm công: web lưu file + tạo attendance_imports trạng thái queued → job process-attendance-import đọc file, ghi attendance_records, tính lượt trễ → cập nhật processing / done / failed. Client poll trạng thái mỗi 3 giây.
### 9.2 Lịch cron (múi giờ Asia/Ho_Chi_Minh)
| Queue | Lịch | Mục đích |
| explanation-sweep | 0 * * * 1-6 (mỗi giờ) | Gửi nhắc giải trình; chuyển lượt quá hạn sang “Không giải trình”; gọi evaluate-late-warnings |
| open-rating-period | 5 0 1 * * | Mở kỳ xếp loại tháng trước, tính gợi ý A/B/C |
| rating-reminders | 0 8 3,5 * * | Nhắc quản lý chưa nộp xếp loại |
| daily-alerts | 0 7 * * * | Chuyển trạng thái chuyến công tác; cảnh báo hộ chiếu, CCCD, báo cáo quá hạn, Đoàn viên 30 tuổi, Đảng viên dự bị > 12 tháng; gửi daily-hr-digest |
| purge | 30 2 * * * | Xóa phiên hết hạn, thông báo đã đọc > 90 ngày, file tạm nhập liệu > 30 ngày |

Queue theo sự kiện (không theo lịch): send-email, process-attendance-import, evaluate-late-warnings, reconcile-makeup (sau mỗi lần nhập chấm công có ngày làm bù).
## 10. Kiểm thử
| Vitest · Playwright |
| Unit test cho quy tắc nghiệp vụ · E2E cho luồng chính |

| Package | Phiên bản | Mục đích | Quyết định |
| vitest | 5.1.2 | Unit test | Bắt buộc cho src/server/rules/* (logic thuần, không phụ thuộc CSDL) |
| @playwright/test | 1.66.0 | E2E trên trình duyệt | Chạy với CSDL test đã seed + Mailpit để kiểm tra mail |

| Vì sao khác mẫu (mẫu chỉ dùng E2E) |
| Các quy tắc tính trễ, hạn 2 ngày làm việc, ngưỡng cảnh báo và gợi ý A/B/C quyết định xếp loại của người lao động. Chúng có nhiều trường hợp biên (nghỉ lễ, nghỉ nửa ngày, công tác, quên chấm công) nên phải có unit test riêng, không thể chỉ dựa vào E2E. |

### 10.1 Cấu trúc test
- src/server/rules/*.test.ts — unit test cạnh file logic: late.test.ts, working-days.test.ts, warnings.test.ts, rating-suggestion.test.ts, makeup-reconcile.test.ts, award-eligibility.test.ts.
- tests/e2e/*.spec.ts — mỗi luồng chính một file; page object trong tests/e2e/pages/.
- E2E chạy với docker compose -f docker-compose.test.yml up (postgres + mailpit), seed bằng npm run db:seed:test.
### 10.2 Luồng E2E bắt buộc
- HR nhập file chấm công → lượt trễ được tạo → mail xuất hiện trong Mailpit → nhân viên bấm link, giải trình → quản lý duyệt → nhân viên nhận mail kết quả.
- Nhập lại cùng file → không có mail mới.
- 3 lượt không chấp nhận → mail cảnh báo mức 1 gửi đúng 1 lần.
- Đăng ký công bù kèm file kế hoạch → duyệt → nhập chấm công ngày bù → trạng thái “Đã bù”.
- Mở kỳ xếp loại → quản lý áp gợi ý, sửa 1 người sang C có lý do → HR chốt → nhân viên thấy kết quả.
- Nhân viên sửa CCCD → HR duyệt → lịch sử thay đổi ghi nhận.
- Phân quyền: MANAGER không mở được hồ sơ ngoài đơn vị (403); HR không có party.view không thấy trường Đảng viên.
- Đăng nhập, đăng xuất, đặt lại mật khẩu, khóa sau 5 lần sai.
## 11. Công cụ phát triển
| Package / công cụ | Phiên bản | Mục đích | Quyết định |
| eslint | 10.17.0 | Lint | Flat config eslint.config.mjs |
| eslint-config-next | 16.5.2 | Bộ rule Next.js | Khớp phiên bản next |
| prettier | 3.10.3 | Format code | Chạy khi lưu và trước commit |
| prettier-plugin-tailwindcss | 0.8.1 | Sắp thứ tự class Tailwind | Tránh xung đột merge |
| Docker Desktop / Docker Engine + Compose v2 | bản ổn định mới nhất | Chạy postgres, mailpit khi dev; đóng gói production | Bắt buộc |
| Mailpit (image axllent/mailpit) | ghi tag cụ thể vào compose khi setup | Bắt mail khi dev/test | Không gửi mail thật ngoài production |

### 11.1 Prettier
.prettierrc: { "semi": false, "singleQuote": true, "tabWidth": 2, "trailingComma": "es5", "plugins": ["prettier-plugin-tailwindcss"] }
### 11.2 ESLint
Flat config kế thừa eslint-config-next; thêm no-console: warn và rule no-restricted-imports cấm import @/server/db từ src/app/** và src/components/** (ép đi qua lớp service).
## 12. Biến môi trường
Tạo .env cho dev từ .env.example; production cấu hình trong file .env.production trên máy chủ (quyền 600). Không commit file chứa giá trị thật.
| Biến | Phạm vi | Mô tả |
| DATABASE_URL | Server, worker | Chuỗi kết nối PostgreSQL |
| BETTER_AUTH_SECRET | Server | Chuỗi ngẫu nhiên ký phiên: openssl rand -base64 32 |
| BETTER_AUTH_URL / APP_URL | Server, worker | URL gốc của ứng dụng, dùng tạo link trong mail (vd. https://nhansu.donvi.vn) |
| DATA_ENCRYPTION_KEY | Server, worker | Khóa AES-256 (32 byte, base64) mã hóa CCCD, thông tin Đảng viên, ảnh CCCD. Mất khóa = mất dữ liệu: lưu bản sao ngoại tuyến |
| DATA_HASH_PEPPER | Server, worker | Chuỗi bí mật cho HMAC kiểm tra trùng CCCD |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD | Worker | Máy chủ mail của đơn vị |
| EMAIL_FROM | Worker | Địa chỉ gửi, vd. "Nhân sự nội bộ" <noreply@donvi.vn> |
| EMAIL_RATE_PER_MINUTE | Worker | Mặc định 30 |
| FILE_STORAGE_DIR | Server, worker | Thư mục lưu file, vd. /data/files |
| MS_ENTRA_CLIENT_ID, MS_ENTRA_CLIENT_SECRET, MS_ENTRA_TENANT_ID | Server | Chỉ khi bật SSO Microsoft 365 |
| TZ | Container | Asia/Ho_Chi_Minh |
| SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD | Seed | Tài khoản ADMIN đầu tiên do prisma/seed.ts tạo (bắt buộc đổi mật khẩu lần đăng nhập đầu). Xóa khỏi .env.production sau khi seed. |

## 13. Cấu trúc thư mục
Claude Code phải theo đúng cấu trúc này.
| Đường dẫn | Nội dung |
| src/app/(auth)/ | Đăng nhập, quên mật khẩu, đặt lại mật khẩu, kích hoạt tài khoản |
| src/app/(app)/ | Mọi trang sau đăng nhập (route theo tab App Flow) |
| src/app/api/ | Route Handlers: auth/[...all], files/[id], exports/*, imports/*/status |
| src/components/ui/ | Mã nguồn shadcn/ui |
| src/components/layout/ | Sidebar, top bar, breadcrumb, app shell |
| src/components/data-table/ | DataTable dùng chung |
| src/components/[module]/ | Component theo module: profile, unions, trips, awards, ratings, attendance, makeup, reports, admin |
| src/server/db.ts | Prisma Client |
| src/server/auth.ts | Cấu hình better-auth + hàm getActor() |
| src/server/services/ | Truy vấn/ghi dữ liệu có kiểm tra quyền — nơi duy nhất được dùng db |
| src/server/actions/ | Server Actions (mỏng, gọi services) |
| src/server/rules/ | Logic nghiệp vụ thuần + unit test |
| src/server/storage/ | Lưu file |
| src/server/crypto.ts | Mã hóa/giải mã trường nhạy cảm, HMAC |
| src/server/excel/ | Đọc file chấm công, nhập hàng loạt, xuất báo cáo |
| src/server/email/ | enqueueEmail, mẫu React Email (templates/*.tsx) |
| src/worker/ | Entry worker + handler từng queue |
| src/lib/schemas/ | Zod schema + type |
| src/lib/utils.ts | cn() và helper chung |
| src/lib/constants.ts | Nhãn tiếng Việt cho enum (trạng thái, vai trò, lý do) |
| src/generated/prisma/ | Prisma Client sinh ra (gitignore) |
| prisma/schema.prisma, prisma/migrations/, prisma/seed.ts | Schema, migration, seed |
| tests/e2e/ | Playwright |
| docker/ | Dockerfile, nginx.conf |

## 14. package.json đầy đủ
| Quan trọng |
| Dùng phiên bản chính xác, không có tiền tố ^ hay ~. Thêm package mới phải ghi vào tài liệu này kèm lý do. |

```
{
  "name": "internal-employee",
  "version": "1.0.0",
  "private": true,
  "engines": { "node": ">=24.0.0" },
  "scripts": {
    "dev": "next dev",
    "build": "prisma generate && next build && tsc -p tsconfig.worker.json",
    "start": "next start",
    "worker": "tsx watch src/worker/index.ts",
    "worker:prod": "node dist/worker/index.js",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:seed": "tsx prisma/seed.ts",
    "db:seed:test": "tsx prisma/seed.ts --test"
  },
  "dependencies": {
    "@date-fns/tz": "1.5.0",
    "@hookform/resolvers": "7.0.21",
    "@prisma/adapter-pg": "7.10.1",
    "@prisma/client": "7.10.1",
    "@react-email/components": "1.0.12",
    "@react-email/render": "2.3.2",
    "@tanstack/react-query": "5.108.7",
    "@tanstack/react-table": "9.3.1",
    "better-auth": "1.7.30",
    "class-variance-authority": "0.7.1",
    "clsx": "2.1.1",
    "date-fns": "4.4.0",
    "exceljs": "4.4.0",
    "lucide-react": "1.93.0",
    "next": "16.5.2",
    "nodemailer": "10.6.7",
    "nuqs": "2.10.3",
    "pg": "8.23.1",
    "pg-boss": "12.42.1",
    "react": "19.3.1",
    "react-dom": "19.3.1",
    "react-hook-form": "7.93.0",
    "recharts": "3.11.3",
    "sonner": "2.0.8",
    "tailwind-merge": "3.7.3",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@playwright/test": "1.66.0",
    "@tailwindcss/postcss": "4.3.5",
    "@tanstack/react-query-devtools": "5.108.7",
    "@types/node": "26.6.12",
    "@types/nodemailer": "8.0.2",
    "@types/pg": "8.23.1",
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "eslint": "10.17.0",
    "eslint-config-next": "16.5.2",
    "postcss": "8.5.35",
    "prettier": "3.10.3",
    "prettier-plugin-tailwindcss": "0.8.1",
    "prisma": "7.10.1",
    "tailwindcss": "4.3.5",
    "tsx": "4.23.16",
    "tw-animate-css": "1.5.0",
    "typescript": "6.0.3",
    "vitest": "5.1.2"
  }
}
```
## 15. Docker Compose (production)
| Service | Image / build | Ghi chú |
| web | build từ docker/Dockerfile (Next.js standalone, Node 24 alpine) | Chạy prisma migrate deploy rồi node server.js; cổng 3000 chỉ mở cho nginx |
| worker | cùng image, lệnh npm run worker:prod | 1 instance; restart unless-stopped |
| postgres | postgres:17-alpine | Volume pgdata; không mở cổng ra ngoài |
| nginx | nginx:stable-alpine | TLS (chứng chỉ nội bộ hoặc của đơn vị), client_max_body_size 12m |
| backup | postgres:17-alpine + cron | pg_dump hằng ngày 01:00, giữ 30 bản, mã hóa bằng age/gpg trước khi chép ra ổ sao lưu |

Volume dùng chung files gắn vào cả web và worker tại /data/files; volume này cũng phải nằm trong kế hoạch sao lưu.
— Hết tài liệu —