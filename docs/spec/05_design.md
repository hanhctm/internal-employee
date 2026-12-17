# Internal Employee — Design System
| Internal Employee (IE) |
| Content Guidelines & Design System |
| Nguồn sự thật duy nhất cho mọi quyết định giao diện. Claude Code làm đúng tài liệu này, không tự đưa ra lựa chọn thiết kế. |
| Version 1.0 | Tháng 12/2026 | Audience: Claude Code |

| Hạng mục | Lựa chọn |
| Giọng giao diện | Công cụ nội bộ hành chính: rõ ràng, nghiêm túc, không trang trí |
| Chế độ màu | Chỉ giao diện sáng trong v1; token đặt tên theo ngữ nghĩa để thêm chế độ tối sau mà không sửa component |
| Font | Be Vietnam Pro cho mọi chữ (thiết kế riêng cho tiếng Việt, dấu không bị cắt); JetBrains Mono cho mã số |
| Màu chủ đạo | Xanh cảng #0B4F8A — giả định, thay bằng màu nhận diện của đơn vị nếu có |
| Icon | Lucide React, nét mảnh (stroke 1.75), không dùng icon đặc |
| Bo góc | 6px mặc định; 4px cho badge và ô nhỏ |
| Mật độ | Vừa: bảng dày (dòng 44px) cho màn HR; thẻ và nút lớn (≥ 44px chạm) cho màn EMPLOYEE trên mobile |
| Bóng | Rất nhẹ, chỉ cho popover, dialog, drawer. Thẻ dùng viền, không dùng bóng |
| Ngôn ngữ | Tiếng Việt có dấu, xưng hô “bạn”, câu ngắn, động từ ở đầu nút |
| Định dạng | Ngày dd/mm/yyyy, giờ HH:mm (24 giờ), số có dấu chấm nghìn (1.250.000), tiền “1.250.000 đ” |
| Xếp loại A/B/C | A xanh lá, B xanh dương, C đỏ — luôn kèm chữ, không chỉ dựa vào màu |
| Tham chiếu | GOV.UK Design System (rõ ràng, dễ tiếp cận), Linear (bảng dữ liệu gọn) |

## 1. Nguyên tắc thiết kế
Năm nguyên tắc quyết định mọi lựa chọn giao diện. Khi phân vân, kiểm tra lựa chọn với các nguyên tắc này.
| Nguyên tắc | Quy tắc áp dụng |
| Việc cần làm trước | Mỗi màn hình mở đầu bằng điều người dùng phải xử lý (giải trình, duyệt, xếp loại). Số liệu tham khảo để sau. |
| Một phút trên điện thoại | Luồng nhân viên (giải trình, công bù, hồ sơ) hoàn thành được bằng một tay trên màn hình 360px, không cuộn ngang. |
| Công bằng và minh bạch | Mọi con số ảnh hưởng tới người lao động (số phút trễ, lượt tính ngưỡng, gợi ý xếp loại) có giải thích “vì sao” ngay cạnh nó. Không có kết luận không lý do. |
| Bảo vệ dữ liệu cá nhân | Trường nhạy cảm hiển thị đã che theo mặc định; xem đầy đủ phải bấm và được ghi nhật ký. Không đưa dữ liệu nhạy cảm vào toast, tiêu đề trang hay URL. |
| Nhất quán | Cùng loại component thì cùng hình dạng và hành vi. Không style riêng lẻ. Không viết mã màu trực tiếp trong component. |

## 2. Hệ màu
IE dùng hệ token CSS variable. Component chỉ dùng tên token qua class Tailwind (bg-background, text-foreground, border-border…).
| Quy tắc bắt buộc |
| Không viết mã hex trong class Tailwind hay style inline. Không dùng trực tiếp slate-*, gray-*, green-*… trong component — chỉ dùng token ở mục 2.2 và 2.3. Mọi token khai báo trong globals.css (mục 15). |

### 2.1 Bảng màu thương hiệu
| Tên | Hex | Dùng cho |
| Xanh cảng 700 | #0B4F8A | Nút chính, link, mục sidebar đang chọn, vòng focus |
| Xanh cảng 800 | #093F6E | Hover nút chính; nền khối logo sidebar |
| Xanh cảng 50 | #EEF5FB | Nền mục sidebar đang chọn, nền dòng bảng đang chọn |
| Xanh ngọc 700 | #0B726E | Nhấn phụ: chip đoàn thể, số liệu nổi bật trên dashboard |
| Xanh ngọc 50 | #E8F6F5 | Nền chip đoàn thể |

Màu thương hiệu là giả định. Nếu đơn vị có bộ nhận diện, chỉ cần thay 5 giá trị này trong globals.css; kiểm tra lại độ tương phản chữ trắng trên màu chính ≥ 4,5:1.
### 2.2 Token ngữ nghĩa
| Token | Giá trị | Dùng cho |
| --background | #FFFFFF | Nền trang nội dung |
| --foreground | #0F1B2A | Chữ chính |
| --surface | #F6F8FA | Nền vùng app shell (sau thẻ), nền header bảng |
| --card / --card-foreground | #FFFFFF / #0F1B2A | Thẻ, panel, drawer |
| --popover / --popover-foreground | #FFFFFF / #0F1B2A | Dropdown, tooltip, popover |
| --primary / --primary-foreground | #0B4F8A / #FFFFFF | Nút chính, link |
| --secondary / --secondary-foreground | #EEF1F4 / #0F1B2A | Nút phụ có nền |
| --muted / --muted-foreground | #F3F5F7 / #5B6776 | Nền vô hiệu; chữ phụ, placeholder, nhãn |
| --accent / --accent-foreground | #EEF5FB / #0B4F8A | Hover mục menu, mục đang chọn |
| --border | #DDE3E9 | Viền, đường kẻ |
| --input | #8794A1 | Viền ô nhập, checkbox, radio (tương phản 3,1:1 với nền trắng theo WCAG 1.4.11) |
| --ring | #0B4F8A | Vòng focus |
| --destructive / --destructive-foreground | #C62828 / #FFFFFF | Hành động từ chối, xóa, lỗi |

### 2.3 Màu trạng thái
Dùng cho badge, cảnh báo, ô chọn A/B/C. Kiểu: nền nhạt + chữ đậm cùng sắc.
| Token | Nền | Chữ | Ngữ nghĩa |
| success | #E6F4EA | #1E6B34 | Đã duyệt, được chấp nhận, đã bù, hoàn thành, xếp loại A |
| info | #E7F0FA | #0B4F8A | Đang xử lý, chờ duyệt, đang công tác, xếp loại B |
| warning | #FDF3E1 | #8A5300 | Chờ giải trình, cần bổ sung, sắp hết hạn, cảnh báo mức 1, bù thiếu |
| danger | #FCE8E8 | #A11D1D | Không chấp nhận, không giải trình, quá hạn, từ chối, cảnh báo mức 2–3, xếp loại C |
| neutral | #EEF1F4 | #3F4A57 | Đã hủy, nghỉ việc, dự kiến, đã kết thúc |

Mọi cặp nền/chữ ở mục 2.1–2.3 đã được tính tương phản ≥ 4,5:1 (thấp nhất: chữ xanh ngọc trên nền chip 5,2:1). Trạng thái không bao giờ chỉ thể hiện bằng màu: badge luôn có chữ, ô A/B/C luôn có ký tự.
### 2.4 Gradient
Không dùng gradient ở bất kỳ đâu trong v1.
## 3. Typography
| Nạp font |
| Dùng next/font/google: Be_Vietnam_Pro({ subsets: ['vietnamese','latin'], weight: ['400','500','600','700'], variable: '--font-be-vietnam', display: 'swap' }) và JetBrains_Mono({ subsets: ['latin'], weight: ['400','500'], variable: '--font-jetbrains' }). Font được Next.js tải về lúc build và phục vụ từ chính máy chủ, không gọi Google khi người dùng mở trang — phù hợp mạng nội bộ. |

### 3.1 Font
| Vai trò | Font | Weight | Biến Tailwind |
| Tiêu đề + nội dung + giao diện | Be Vietnam Pro | 400, 500, 600, 700 | font-sans |
| Mã số (mã NV, số quyết định, giờ chấm công trong bảng) | JetBrains Mono | 400, 500 | font-mono |

Be Vietnam Pro được thiết kế cho tiếng Việt: dấu chồng (ệ, ữ, ậ) không dính dòng trên và không bị cắt trong ô nhập cao 40px. Không dùng font thứ hai cho tiêu đề.
### 3.2 Thang cỡ chữ
| Token | Cỡ | Line height | Weight | Dùng cho |
| text-2xl | 24px | 1.35 | 600 | Tiêu đề trang (h1) |
| text-xl | 20px | 1.4 | 600 | Tiêu đề khối, tiêu đề dialog/drawer |
| text-lg | 18px | 1.5 | 600 | Tiêu đề thẻ; con số trên thẻ thống kê dùng text-3xl 600 |
| text-base | 16px | 1.6 | 400 | Nội dung, ô nhập trên mobile (tránh iOS tự phóng to) |
| text-sm | 14px | 1.5 | 400 / 500 | Ô bảng, nhãn form, nút, ô nhập trên desktop |
| text-xs | 12px | 1.5 | 500 | Badge, thời gian, chú thích nhỏ |

### 3.3 Quy tắc chữ
- Không viết hoa toàn bộ (uppercase) ở bất kỳ đâu: chữ hoa tiếng Việt có dấu khó đọc.
- Không dùng weight 800/900. Weight chỉ dùng để tạo thứ bậc.
- Đoạn văn dài tối đa 72 ký tự mỗi dòng (max-w-prose).
- Số trong bảng và thẻ thống kê dùng tabular-nums để cột thẳng hàng; căn phải cột số.
- Chữ luôn dùng token màu (text-foreground, text-muted-foreground, text-primary), không dùng màu Tailwind thô.
## 4. Spacing
Thang 4px mặc định của Tailwind. Không dùng giá trị tùy ý (p-[13px]).
| Vị trí | Giá trị |
| Padding vùng nội dung trang | p-6 desktop, p-4 mobile |
| Khoảng cách giữa các khối trong trang | space-y-6 |
| Padding thẻ | p-5; thẻ thống kê p-4 |
| Khoảng cách trường trong form | space-y-4; nhãn → ô gap-1.5 |
| Lưới thẻ thống kê | grid gap-4 sm:grid-cols-2 xl:grid-cols-4 |
| Ô bảng | px-3 py-2.5, chiều cao dòng 44px |
| Vùng chạm trên mobile | Tối thiểu 44 × 44px |

## 5. Layout
### 5.1 App shell
- Desktop (≥ 1024px): sidebar cố định trái rộng 248px, nền bg-surface, viền phải border-border; top bar cao 56px; nội dung bg-background, rộng tối đa 1440px, căn giữa.
- Tablet/mobile (< 1024px): sidebar ẩn, mở bằng nút menu thành Sheet từ trái; top bar giữ nguyên.
- Trang form đơn (giải trình, đăng ký công bù): nội dung rộng tối đa 640px; trên mobile nút chính dính đáy màn hình (sticky bottom-0), rộng toàn phần.
### 5.2 Sidebar
- Đầu sidebar: logo/tên đơn vị cao 56px (thẳng hàng top bar).
- Tiêu đề nhóm (Cá nhân / Quản lý / Quản trị): text-xs font-medium text-muted-foreground px-3 pt-4 pb-1.
- Mục: cao 36px, rounded-md px-3 gap-3, icon 18px; hover bg-accent; đang chọn bg-accent text-accent-foreground font-medium + vạch dọc 3px màu primary bên trái.
- Số đếm (Cần xử lý): badge tròn bg-primary text-primary-foreground text-xs căn phải; ẩn khi bằng 0.
### 5.3 Top bar
- Cao 56px, border-b border-border bg-background.
- Ô tìm rộng 360px (desktop), hiển thị gợi ý phím Ctrl K; trên mobile thu thành nút icon kính lúp mở dialog tìm.
- Chuông: nút icon 36px, chấm đỏ + số khi có thông báo chưa đọc (tối đa hiển thị “9+”).
### 5.4 Breadcrumb
Nằm trên tiêu đề trang, text-sm text-muted-foreground, phân cách bằng icon ChevronRight 14px. Mục cuối text-foreground, không phải link. Trên mobile chỉ hiện mục cha gần nhất dạng “‹ Quay lại …”.
### 5.5 Page header
- Hàng 1: breadcrumb. Hàng 2: tiêu đề trang (text-2xl 600) bên trái, nút hành động bên phải (tối đa 1 nút chính + 2 nút phụ; còn lại vào menu “…”).
- Hàng 3 (tùy chọn): mô tả 1 câu text-sm text-muted-foreground hoặc thanh tab.
- Bộ lọc danh sách nằm trên bảng, không nằm trong header.
## 6. Đặc tả component
Mọi component dựng trên shadcn/ui và chỉnh theo bảng dưới đây. Không thêm biến thể ngoài danh sách.
### 6.1 Nút
| Biến thể | Mặc định | Hover | Dùng cho |
| default (chính) | bg-primary text-primary-foreground | bg-primary/90 | Gửi giải trình, Duyệt, Lưu, Nộp xếp loại — tối đa 1 nút chính mỗi vùng |
| outline (phụ) | border border-input bg-background | bg-accent | Hủy, Xuất Excel, Sửa |
| ghost | trong suốt, text-muted-foreground | bg-accent text-foreground | Hành động trong dòng bảng, nút icon |
| destructive | bg-destructive text-destructive-foreground | bg-destructive/90 | Từ chối, Không chấp nhận, Khóa tài khoản, Mở lại kỳ — luôn qua dialog xác nhận |
| link | text-primary underline-offset-4 | underline | Link trong văn bản |

| Kích thước | Class | Dùng cho |
| default | h-10 px-4 text-sm font-medium | Mặc định |
| sm | h-8 px-3 text-xs font-medium | Trong dòng bảng, bộ lọc |
| lg | h-12 px-6 text-base font-medium | Nút chính dính đáy trên mobile, trang đăng nhập |
| icon | h-9 w-9 | Nút chỉ có icon — bắt buộc có Tooltip và aria-label |

- Nhãn nút bắt đầu bằng động từ: “Gửi giải trình”, không phải “OK” hay “Xác nhận” chung chung.
- Đang xử lý: thay icon bằng Loader2 animate-spin, giữ nhãn, khóa nút để chống bấm hai lần.
- Focus: focus-visible:ring-2 ring-ring ring-offset-2 — không bao giờ bỏ.
### 6.2 Ô nhập
| Thuộc tính | Đặc tả |
| Chiều cao | h-10; textarea min-h-24 resize-y |
| Viền | border border-input rounded-md |
| Cỡ chữ | text-base trên mobile, md:text-sm |
| Focus | ring-2 ring-ring border-primary |
| Lỗi | border-destructive + dòng text-xs text-destructive có icon AlertCircle 14px bên dưới; aria-invalid + aria-describedby |
| Nhãn | text-sm font-medium trên ô; trường bắt buộc thêm dấu * màu destructive |
| Chú thích | text-xs text-muted-foreground dưới ô |
| Chọn ngày | Popover + Calendar locale vi, tuần bắt đầu Thứ 2; cho phép gõ tay dd/mm/yyyy |
| Chọn giờ | Input type="time" 24 giờ, bước 5 phút |
| Chọn file | Vùng kéo-thả viền nét đứt + nút “Chọn file”; hiển thị tên, dung lượng, nút xóa; trên mobile có thêm “Chụp ảnh” (capture="environment") với ô minh chứng |
| Số CCCD | 12 ô số, inputMode="numeric", hiển thị nhóm 079 090 001 234 |

### 6.3 Bảng dữ liệu
- Header bg-surface text-xs font-medium text-muted-foreground, dính khi cuộn (sticky top-0).
- Dòng cao 44px, viền dưới border-border, hover bg-muted/50, dòng được chọn bg-accent.
- Cột số căn phải + tabular-nums; cột trạng thái dùng badge; cột hành động cuối cùng dùng nút ghost sm hoặc menu “…”.
- Thanh hành động hàng loạt xuất hiện phía trên bảng khi có dòng được chọn: “Đã chọn 5” + các nút.
- Phân trang dưới bảng: “1–25 / 312” + nút trước/sau + chọn 25/50/100.
- Dưới 768px: bảng của luồng nhân viên chuyển thành danh sách thẻ; bảng của HR cuộn ngang trong khung, cột đầu cố định.
### 6.4 Thẻ
- rounded-lg border border-border bg-card p-5, không bóng.
- Thẻ thống kê: nhãn text-sm text-muted-foreground, số text-3xl font-semibold tabular-nums, dòng phụ text-xs; cả thẻ là link khi có trang chi tiết (con trỏ + hover bg-muted/40).
- Thẻ “Việc cần làm”: viền trái 3px theo màu trạng thái (warning khi còn hạn, danger khi còn < 24 giờ), nút hành động bên phải.
### 6.5 Dialog, drawer, toast
- Dialog xác nhận: tiêu đề là câu hỏi cụ thể (“Chốt kỳ xếp loại tháng 11/2026?”), mô tả hệ quả 1–2 câu, nút xác nhận mang đúng động từ (“Chốt kỳ”).
- Drawer duyệt (Sheet phải): rộng 480px desktop, toàn màn hình trên mobile; nút hành động dính đáy drawer.
- Toast (sonner): góc dưới phải, 4 giây; thành công/lỗi; không chứa dữ liệu nhạy cảm.
### 6.6 Biểu ngữ (Alert) trong trang
Dùng cho: yêu cầu thay đổi đang chờ duyệt, kỳ đã chốt, quá hạn giải trình, cảnh báo nhập liệu. Nền và chữ theo token trạng thái 2.3, icon 16px bên trái, không có nút đóng.
### 6.7 Bộ chọn A/B/C
- 3 nút liền nhau (ToggleGroup), mỗi nút 40 × 40px, chữ đậm A / B / C.
- Chưa chọn: viền border-input, chữ text-muted-foreground. Đã chọn: nền + chữ theo token (A success, B info, C danger) và viền 2px cùng sắc.
- Phím tắt khi dòng đang focus: A, B, C; mũi tên lên/xuống chuyển dòng.
- Badge gợi ý bên trái: neutral, kèm tooltip lý do gợi ý.
## 7. Badge trạng thái
Badge: inline-flex h-6 items-center rounded px-2 text-xs font-medium, nền/chữ theo token. Component <StatusBadge entity="late" status="REJECTED" /> tra bảng dưới đây từ src/lib/constants.ts; không tự chọn màu tại chỗ.
| Đối tượng | success | info | warning | danger | neutral |
| Lượt đi trễ | Được chấp nhận, Đã bù | Chờ duyệt, Chờ làm bù | Chờ giải trình | Không chấp nhận, Không giải trình | Đã hủy |
| Công bù | Đã duyệt, Đã bù | Chờ duyệt | Cần bổ sung, Bù thiếu | Từ chối, Không đạt | Đã hủy |
| Thay đổi hồ sơ | Đã duyệt | — | Chờ duyệt | Từ chối | Đã hủy |
| Chuyến công tác | Đã báo cáo | Đang công tác | Đã về (chưa báo cáo) | Quá hạn báo cáo | Dự kiến, Đã hủy |
| Kỳ xếp loại | — | Đang mở | Quá hạn nộp | — | Đã chốt |
| Xếp loại | A | B | — | C | Chưa xếp |
| Cảnh báo đi trễ | — | — | Mức 1 | Mức 2, Mức 3 | — |
| Lô nhập chấm công | Xong | Đang xử lý | Đang chờ | Lỗi | — |
| Nhân viên | Đang làm việc | — | — | — | Nghỉ việc |

Chip đoàn thể (ĐTN, HPN, ĐV, CĐ) là loại riêng: nền Xanh ngọc 50, chữ Xanh ngọc 700, rounded-full px-2 text-xs, có tooltip tên đầy đủ.
## 8. Biểu đồ
Recharts qua component chart của shadcn/ui. Màu lấy từ token --chart-* (mục 15), không tự đặt.
| Biểu đồ | Kiểu | Quy tắc |
| Tỷ lệ A/B/C theo tháng (dashboard HR/LEADER) | Cột chồng 100%, 6 tháng | A dưới cùng, C trên cùng; màu success/info/danger; nhãn % trong cột khi ≥ 8% |
| Xếp loại theo bộ phận (LEADER) | Cột ngang chồng 100%, sắp theo tỷ lệ C giảm dần | Tên bộ phận bên trái, không xoay chữ |
| Lượt đi trễ theo tháng | Cột đơn, 12 tháng | Một màu (--chart-1); đường ngang nét đứt = trung bình 12 tháng |

- Trục và lưới --border, chữ trục text-xs text-muted-foreground; số theo định dạng vi-VN.
- Tooltip hiển thị số tuyệt đối và %, vd. “B: 142 người (31%)”.
- Mỗi biểu đồ có nút “Xem bảng số liệu” mở bảng tương đương (tiếp cận cho trình đọc màn hình).
## 9. Icon
Lucide React, strokeWidth={1.75}. Cỡ: 16px trong nút/ô nhập/badge, 18px trong sidebar, 20px trong thẻ thống kê. Màu kế thừa màu chữ (currentColor).
| Chức năng | Icon |
| Tổng quan | LayoutDashboard |
| Hồ sơ của tôi / Nhân viên | UserRound / Users |
| Chấm công | CalendarClock |
| Đi trễ / Giải trình | Clock3 / MessageSquareText |
| Công bù | CalendarPlus |
| Cảnh báo | TriangleAlert |
| Cần xử lý | Inbox |
| Xếp loại | ClipboardCheck |
| Đoàn thể | Flag |
| Công tác nước ngoài | Plane |
| Thi đua khen thưởng | Award |
| Báo cáo / Xuất Excel | FileBarChart / FileSpreadsheet |
| Nhập file | Upload |
| Thân nhân | HeartHandshake |
| CCCD (che/hiện) | IdCard + Eye / EyeOff |
| Quản trị | Settings |
| Nhật ký | History |

## 10. Bóng
| Cấp | Class | Dùng cho |
| 0 | không | Thẻ, bảng, sidebar (dùng viền) |
| 1 | shadow-sm | Thanh nút dính đáy trên mobile |
| 2 | shadow-md | Dropdown, popover, tooltip |
| 3 | shadow-lg | Dialog, drawer |

## 11. Dark mode
Không có trong v1. Mọi màu đã qua token nên khi cần chỉ thêm khối .dark { … } trong globals.css và next-themes. Không cài next-themes trong v1.
## 12. Chuyển động
- Chỉ dùng animation sẵn có của shadcn/ui (fade/zoom cho dialog, slide cho sheet) qua tw-animate-css, 150–200ms.
- Không animation trang trí, không số đếm chạy.
- Skeleton (animate-pulse) cho vùng tải > 300ms; không dùng spinner toàn trang.
- Tôn trọng prefers-reduced-motion: tắt animation khi người dùng bật.
## 13. Nội dung và giọng văn
| Quy tắc | Đúng | Sai |
| Xưng hô “bạn”, trung tính, lịch sự | “Bạn có 1 lượt đi trễ cần giải trình.” | “Anh/chị đã vi phạm nội quy.” |
| Nói sự việc, không phán xét | “Vào lúc 07:42, trễ 12 phút so với ca 07:30.” | “Bạn đi muộn quá!” |
| Con số cụ thể + hạn cụ thể | “Hạn giải trình: 10:15 Thứ 3, 22/12/2026.” | “Vui lòng giải trình sớm.” |
| Nhãn nút là động từ | “Gửi giải trình”, “Chốt kỳ” | “OK”, “Submit” |
| Lỗi nói cách sửa | “Số CCCD phải có đủ 12 chữ số.” | “Dữ liệu không hợp lệ.” |
| Cảnh báo nêu ngưỡng | “Bạn đã có 3 lượt trễ không được chấp nhận trong tháng 12. Từ lượt thứ 5, xếp loại tháng có thể bị ảnh hưởng.” | “CẢNH BÁO!!!” |
| Thuật ngữ thống nhất | giải trình, công bù, xếp loại, đoàn thể, chốt kỳ | lúc “giải trình” lúc “báo cáo lý do”; lúc “công bù” lúc “làm bù giờ” |

- Tiêu đề mail: [Nhân sự]  + việc cần làm + ngày, vd. “[Nhân sự] Giải trình đi trễ ngày 18/12/2026”.
- Mail luôn có một nút hành động duy nhất và hạn chót; không đưa số CCCD, thông tin thân nhân hay Đảng viên vào mail.
- Ngày trong câu: “Thứ 6, 18/12/2026”; thời gian tương đối chỉ trong thông báo (“2 giờ trước”), di chuột hiện giờ tuyệt đối.
## 14. Cấu hình Tailwind
Tailwind 4 không dùng tailwind.config.ts. Mọi token khai báo trong src/app/globals.css bằng @theme inline, ánh xạ biến CSS sang class (bg-primary, text-success-foreground…). postcss.config.mjs chỉ có plugin @tailwindcss/postcss.
| Kiểm tra sau khi dựng |
| Chạy `grep -rnE "#[0-9a-fA-F]{3,6} |

## 15. globals.css — token
```
@import "tailwindcss";
@import "tw-animate-css";

:root {
  --radius: 0.375rem;               /* 6px */

  --background: #FFFFFF;
  --foreground: #0F1B2A;
  --surface: #F6F8FA;
  --card: #FFFFFF;
  --card-foreground: #0F1B2A;
  --popover: #FFFFFF;
  --popover-foreground: #0F1B2A;
  --primary: #0B4F8A;
  --primary-hover: #093F6E;
  --primary-foreground: #FFFFFF;
  --secondary: #EEF1F4;
  --secondary-foreground: #0F1B2A;
  --muted: #F3F5F7;
  --muted-foreground: #5B6776;
  --accent: #EEF5FB;
  --accent-foreground: #0B4F8A;
  --border: #DDE3E9;
  --input: #8794A1;
  --ring: #0B4F8A;
  --destructive: #C62828;
  --destructive-foreground: #FFFFFF;

  --brand-teal: #0B726E;
  --brand-teal-soft: #E8F6F5;

  --success: #E6F4EA;  --success-foreground: #1E6B34;
  --info: #E7F0FA;     --info-foreground: #0B4F8A;
  --warning: #FDF3E1;  --warning-foreground: #8A5300;
  --danger: #FCE8E8;   --danger-foreground: #A11D1D;
  --neutral: #EEF1F4;  --neutral-foreground: #3F4A57;

  --chart-1: #0B4F8A;   /* đi trễ, chuỗi đơn */
  --chart-a: #2E8B57;   /* xếp loại A */
  --chart-b: #3B7DD8;   /* xếp loại B */
  --chart-c: #C62828;   /* xếp loại C */
}

@theme inline {
  --font-sans: var(--font-be-vietnam), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-jetbrains), ui-monospace, monospace;

  --radius-sm: calc(var(--radius) - 2px);   /* 4px: badge, ô nhỏ */
  --radius-md: var(--radius);               /* 6px: nút, ô nhập */
  --radius-lg: calc(var(--radius) + 2px);   /* 8px: thẻ, dialog */

  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-surface: var(--surface);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-hover: var(--primary-hover);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-brand-teal: var(--brand-teal);
  --color-brand-teal-soft: var(--brand-teal-soft);
  --color-success: var(--success);   --color-success-foreground: var(--success-foreground);
  --color-info: var(--info);         --color-info-foreground: var(--info-foreground);
  --color-warning: var(--warning);   --color-warning-foreground: var(--warning-foreground);
  --color-danger: var(--danger);     --color-danger-foreground: var(--danger-foreground);
  --color-neutral: var(--neutral);   --color-neutral-foreground: var(--neutral-foreground);
  --color-chart-1: var(--chart-1);
  --color-chart-a: var(--chart-a);
  --color-chart-b: var(--chart-b);
  --color-chart-c: var(--chart-c);
}

@layer base {
  * { @apply border-border; }
  body { @apply bg-background text-foreground font-sans antialiased; }
  :focus-visible { @apply outline-none ring-2 ring-ring ring-offset-2; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
  }
}
```
— Hết tài liệu —