# Internal Employee — PRD
 · 
| Internal Employee (IE) |
| Product Requirements Document — Phần mềm Quản lý Nhân sự Nội bộ |
| Định nghĩa vấn đề, vai trò người dùng, phạm vi và yêu cầu chức năng cho bản v1 |
| Version 1.0 | Tháng 11/2026 | Trạng thái: Draft | Audience: Đội phát triển & Claude Code |

Bộ tài liệu gồm 6 tab: PRD (tab này), Tech Stack, App Flow, Backend Schema, Design System, Implementation Plan. Tên vai trò, bảng dữ liệu và mã chức năng (M1–M9, FR-x.y) dùng thống nhất giữa các tab.
| Hạng mục | Quyết định |
| Tên sản phẩm | Internal Employee (IE) |
| Loại sản phẩm | Web app nội bộ (responsive, dùng được trên điện thoại) |
| Người dùng | Toàn bộ CBCNV của đơn vị; ước tính 300–2.000 người |
| Vai trò | Nhân viên · Quản lý trực tiếp · Cán bộ Nhân sự (HR) · Ban Giám đốc · Quản trị hệ thống |
| Module v1 | M1 Hồ sơ cá nhân · M2 Đoàn thể · M3 Công tác nước ngoài · M4 Thi đua khen thưởng · M5 Xếp loại A/B/C · M6 Chấm công & đi trễ · M7 Ngày công bù · M8 Báo cáo · M9 Quản trị |
| Chỉ số chính | Thời gian chốt công + xếp loại tháng: từ ~5 ngày làm việc xuống ≤ 1 ngày |
| Nguồn chấm công | Nhập file Excel/CSV từ máy chấm công (v1); API/đồng bộ trực tiếp để v2 |
| Email | SMTP nội bộ / Microsoft 365, gửi tự động theo hàng đợi |
| Đăng nhập | Tài khoản nội bộ (email công ty + mật khẩu); SSO Microsoft 365 là tùy chọn |
| Dữ liệu nhạy cảm | CCCD, thân nhân, thông tin Đảng viên — mã hóa & phân quyền theo trường |
| Ngôn ngữ giao diện | Tiếng Việt |
| Stack | Next.js + Node.js + PostgreSQL (chi tiết ở tab Tech Stack) |

## 1. Tóm tắt điều hành
Internal Employee (IE) gom hồ sơ nhân viên, sinh hoạt đoàn thể, công tác nước ngoài, thi đua khen thưởng, xếp loại tháng và chấm công về một hệ thống web duy nhất. Hiện các dữ liệu này nằm rải rác trong file Excel của phòng Tổ chức, sổ theo dõi của từng tổ chức đoàn thể và email qua lại giữa nhân viên với quản lý.
Trọng tâm v1 là vòng lặp hằng tháng: dữ liệu chấm công được nhập → hệ thống tự phát hiện đi trễ và gửi mail yêu cầu giải trình → quản lý duyệt giải trình và ngày công bù → quản lý xếp loại A/B/C → HR chốt tháng. Kết quả xếp loại 12 tháng là đầu vào để xét danh hiệu thi đua cuối năm và khen thưởng 6 tháng đầu năm.
Năm vai trò dùng hệ thống: Nhân viên tự cập nhật hồ sơ, giải trình và đăng ký công bù; Quản lý trực tiếp duyệt và xếp loại; Cán bộ Nhân sự quản lý dữ liệu gốc và chốt tháng; Ban Giám đốc xem báo cáo; Quản trị hệ thống cấu hình.
| Chỉ số thành công chính |
| Thời gian từ ngày cuối tháng đến khi HR chốt xong công + xếp loại toàn đơn vị: mục tiêu ≤ 1 ngày làm việc sau hạn đánh giá của quản lý (hiện ~5 ngày). Mọi tính năng v1 được ưu tiên theo mức đóng góp vào chỉ số này. |

## 2. Vấn đề hiện tại
### 2.1 Điểm đau
- Hồ sơ nhân viên (SDT, CCCD, địa chỉ, thân nhân) lưu trong nhiều file Excel, không biết bản nào mới nhất; CCCD cập nhật sau sáp nhập địa giới hành chính không được theo dõi.
- Danh sách Đoàn viên, Hội viên phụ nữ, Đảng viên, Đoàn viên công đoàn do từng tổ chức tự giữ, lệch nhau và lệch với danh sách nhân sự.
- Cán bộ đi công tác nước ngoài chỉ nằm trong quyết định giấy; không ai biết tại một thời điểm ai đang ở nước ngoài, hộ chiếu ai sắp hết hạn.
- Thi đua khen thưởng tổng hợp tay mỗi đợt; khó tra cứu lịch sử danh hiệu của một người qua nhiều năm.
- Xếp loại A/B/C hằng tháng do từng bộ phận gửi file về, HR phải gộp và đối chiếu thủ công với chấm công.
- Đi trễ phát hiện muộn, giải trình bằng giấy/tin nhắn, không có cảnh báo khi một người trễ lặp lại; ngày công bù đăng ký miệng, không có kế hoạch đính kèm để đối chiếu.
### 2.2 Tác động
| Điểm đau | Tác động hiện tại | Kết quả mong muốn |
| Hồ sơ phân tán | Sai thông tin khi làm BHXH/BHYT, khó liên lạc khẩn | Một hồ sơ gốc, nhân viên tự cập nhật, HR duyệt |
| Đoàn thể không đồng bộ | Báo cáo số lượng đoàn viên/đảng viên sai lệch | Lọc và thống kê theo nhóm ngay trên hệ thống |
| Công tác nước ngoài không theo dõi | Thiếu báo cáo sau chuyến đi, rủi ro hộ chiếu hết hạn | Sổ theo dõi chuyến đi + cảnh báo tự động |
| Thi đua tổng hợp tay | Mất 3–5 ngày mỗi đợt xét, dễ bỏ sót | Danh sách đủ điều kiện gợi ý từ xếp loại |
| Xếp loại gửi file | ~5 ngày để chốt tháng | Quản lý đánh giá trực tuyến, HR chốt trong 1 ngày |
| Đi trễ xử lý thủ công | Kỷ luật lao động lỏng, tranh chấp khi xếp loại | Mail tự động, giải trình có lưu vết, cảnh báo theo ngưỡng |

## 3. Mục tiêu và ngoài phạm vi
### 3.1 Mục tiêu v1
- Một hồ sơ gốc cho mỗi nhân viên, nhân viên tự cập nhật, thay đổi trường nhạy cảm phải qua HR duyệt.
- Phân loại nhân viên theo 4 tổ chức đoàn thể (Đoàn Thanh niên, Hội Phụ nữ, Đảng viên, Công đoàn), một người thuộc nhiều nhóm.
- Sổ theo dõi công tác nước ngoài với trạng thái thời gian thực và cảnh báo hộ chiếu/báo cáo.
- Ghi nhận đầy đủ 4 loại thành tích: Chiến sĩ thi đua, Lao động tiên tiến, Gia đình Tân Cảng, Khen thưởng 6 tháng đầu năm (danh mục mở rộng được).
- Quy trình xếp loại A/B/C hằng tháng trực tuyến, có hạn chót và khóa sổ sau khi chốt.
- Tự động phát hiện đi trễ, gửi mail giải trình, cảnh báo theo ngưỡng; nhân viên đăng ký ngày công bù kèm kế hoạch.
- Báo cáo xuất Excel cho từng module.
### 3.2 Ngoài phạm vi v1 (để sau)
- Tính lương, thuế TNCN, kê khai BHXH điện tử (chỉ lưu dữ liệu nguồn).
- Đồng bộ trực tiếp với máy chấm công qua API/SDK (v1 nhập file).
- Quản lý nghỉ phép đầy đủ (v1 chỉ nhập ngày nghỉ có phép để không tính trễ).
- Tuyển dụng, đào tạo, KPI chi tiết, hợp đồng lao động.
- Ứng dụng di động native, thông báo Zalo/Teams.
- Quy trình trình ký quyết định cử đi nước ngoài và quyết định khen thưởng (v1 chỉ lưu quyết định đã ký).
- Chấm công bằng GPS/nhận diện khuôn mặt trên điện thoại.
## 4. Vai trò người dùng
Hệ thống có 5 vai trò. Mã vai trò (cột 2) là giá trị dùng trong code, App Flow và Backend Schema. Một người có thể có nhiều vai trò; mọi tài khoản đều có vai trò EMPLOYEE.
| Vai trò | Mã | Phạm vi dữ liệu | Việc chính |
| Nhân viên | EMPLOYEE | Chỉ hồ sơ của mình | Cập nhật hồ sơ, xem công, giải trình đi trễ, đăng ký công bù, xem xếp loại & thành tích của mình |
| Quản lý trực tiếp | MANAGER | Nhân viên trong đơn vị mình quản lý (kể cả đơn vị con) | Duyệt giải trình, duyệt công bù, xếp loại A/B/C tháng, xem cảnh báo đi trễ |
| Cán bộ Nhân sự | HR | Toàn đơn vị | Quản lý hồ sơ, duyệt thay đổi, đoàn thể, công tác nước ngoài, khen thưởng, nhập chấm công, chốt tháng, báo cáo |
| Ban Giám đốc | LEADER | Toàn đơn vị, chỉ xem | Dashboard, báo cáo tổng hợp; xếp loại các trưởng bộ phận trực thuộc |
| Quản trị hệ thống | ADMIN | Cấu hình, không xem trường nhạy cảm | Tài khoản, phân quyền, danh mục, ca làm việc, ngưỡng cảnh báo, mẫu email, nhật ký |

### 4.1 Nhân viên (EMPLOYEE)
|  |  |
| Vai trò | Người dùng đông nhất; phần lớn mở hệ thống bằng điện thoại từ link trong email |
| Công việc chính | Cập nhật SDT/địa chỉ/CCCD/thân nhân, xem bảng công, giải trình đi trễ, đăng ký ngày công bù kèm kế hoạch, xem xếp loại và thành tích của mình |
| Điểm đau | Giải trình bằng giấy/tin nhắn dễ thất lạc; không biết mình đã trễ bao nhiêu lần; phải nộp lại giấy tờ mỗi lần đổi thông tin |
| Thành công là | Mở mail → giải trình xong trong dưới 1 phút; luôn thấy số lần trễ trong tháng và ngưỡng cảnh báo |
| Quyền truy cập | Chỉ dữ liệu của bản thân; sửa trường nhạy cảm tạo yêu cầu chờ HR duyệt |

### 4.2 Quản lý trực tiếp (MANAGER)
|  |  |
| Vai trò | Trưởng/phó phòng, đội trưởng, quản lý 5–50 người |
| Công việc chính | Duyệt giải trình đi trễ, duyệt đăng ký công bù, xếp loại A/B/C hằng tháng, theo dõi cảnh báo đi trễ của đơn vị |
| Điểm đau | Phải tự đối chiếu chấm công khi xếp loại; nhận giải trình qua nhiều kênh; bị HR nhắc nộp file xếp loại |
| Thành công là | Một hộp việc "Cần xử lý" gộp mọi yêu cầu; duyệt hàng loạt; xếp loại có sẵn gợi ý từ dữ liệu công |
| Quyền truy cập | Nhân viên thuộc đơn vị mình quản lý và đơn vị con; không xem CCCD, thân nhân, thông tin Đảng viên |

### 4.3 Cán bộ Nhân sự (HR)
|  |  |
| Vai trò | Người dùng chuyên sâu (phòng Tổ chức – Lao động), dùng máy tính; sở hữu dữ liệu gốc |
| Công việc chính | Quản lý hồ sơ và duyệt thay đổi, cập nhật đoàn thể, sổ công tác nước ngoài, khen thưởng; nhập file chấm công; chốt công và xếp loại tháng; xuất báo cáo |
| Điểm đau | Gộp file từ nhiều bộ phận; dữ liệu lệch giữa các danh sách; tổng hợp thi đua thủ công mỗi đợt |
| Thành công là | Chốt tháng trong 1 ngày; danh sách đề cử thi đua xuất từ hệ thống |
| Quyền truy cập | Toàn đơn vị; xem thông tin Đảng viên chỉ khi có thêm quyền party.view |

### 4.4 Ban Giám đốc (LEADER)
|  |  |
| Vai trò | Lãnh đạo đơn vị; đồng thời là quản lý trực tiếp của các trưởng bộ phận |
| Công việc chính | Xem dashboard (sĩ số, cơ cấu đoàn thể, ai đang ở nước ngoài, tỷ lệ A/B/C, đi trễ); xếp loại trưởng bộ phận |
| Điểm đau | Không có số liệu tức thời; phải chờ phòng Tổ chức tổng hợp |
| Thành công là | Một màn hình tổng quan cập nhật theo ngày |
| Quyền truy cập | Toàn đơn vị, chỉ xem; sửa chỉ với xếp loại của cấp dưới trực tiếp |

### 4.5 Quản trị hệ thống (ADMIN)
|  |  |
| Vai trò | Cán bộ CNTT vận hành hệ thống |
| Công việc chính | Tài khoản, phân quyền, cây đơn vị, ca làm việc, ân hạn, ngưỡng cảnh báo, mẫu email, lịch nghỉ lễ, danh mục danh hiệu, nhật ký hệ thống |
| Điểm đau | Mọi thay đổi quy định đều phải nhờ sửa code |
| Thành công là | Đổi ngưỡng, ca, mẫu mail trên giao diện, có hiệu lực ngay |
| Quyền truy cập | Cấu hình toàn hệ thống; không xem CCCD, thân nhân, Đảng viên |

## 5. Yêu cầu chức năng
Mỗi module có mã M1–M9; mỗi yêu cầu có mã FR-x.y để Implementation Plan và test tham chiếu. Ưu tiên: P0 = bắt buộc cho v1, P1 = nên có trong v1.
### 5.1 Xác thực và phân quyền
- FR-0.1 (P0) Đăng nhập bằng email công ty + mật khẩu; ADMIN/HR tạo tài khoản, không tự đăng ký.
- FR-0.2 (P0) Lần đăng nhập đầu bắt buộc đổi mật khẩu; đặt lại mật khẩu qua email (link hết hạn sau 30 phút).
- FR-0.3 (P0) Phân quyền theo vai trò (EMPLOYEE, MANAGER, HR, LEADER, ADMIN) và theo phạm vi đơn vị, kiểm tra ở tầng API và tầng truy vấn dữ liệu.
- FR-0.4 (P0) Quyền bổ sung theo trường: pii.view (CCCD, thân nhân), party.view (thông tin Đảng viên).
- FR-0.5 (P1) Đăng nhập một lần (SSO) Microsoft 365 nếu đơn vị dùng M365.
- FR-0.6 (P0) Phiên đăng nhập hết hạn sau 8 giờ; khóa tài khoản 15 phút sau 5 lần sai mật khẩu.
- FR-0.7 (P0) Link trong email (giải trình, duyệt) dẫn thẳng tới màn hình xử lý sau khi đăng nhập.
### 5.2 M1 — Hồ sơ cá nhân
#### 5.2.1 Thông tin quản lý
| Nhóm | Trường | Bắt buộc |
| Cơ bản | Mã NV, họ tên, ngày sinh, giới tính, đơn vị, chức vụ, ngày vào làm, email công ty, ảnh đại diện | Có (trừ ảnh) |
| Liên lạc | Số điện thoại chính, số phụ, email cá nhân, người liên hệ khẩn cấp | SDT chính |
| CCCD | Số CCCD (12 số), ngày cấp, nơi cấp, ngày hết hạn, ảnh mặt trước/sau | Số, ngày cấp, nơi cấp |
| Địa chỉ | Thường trú và nơi ở hiện tại: số nhà/đường, phường/xã, tỉnh/thành (theo danh mục hành chính 2 cấp) | Thường trú |
| Bảo hiểm | Mã số BHXH, nơi đăng ký KCB ban đầu | Mã BHXH |
| Thân nhân đóng bảo hiểm | Họ tên, quan hệ, ngày sinh, giới tính, số CCCD/định danh, mã BHYT, hình thức tham gia, từ ngày – đến ngày | Họ tên, quan hệ, ngày sinh |

#### 5.2.2 Chức năng
- FR-1.1 (P0) Nhân viên xem và sửa thông tin liên lạc, địa chỉ hiện tại — có hiệu lực ngay.
- FR-1.2 (P0) Sửa CCCD, địa chỉ thường trú, thân nhân → tạo yêu cầu thay đổi kèm ảnh minh chứng, chờ HR duyệt; HR thấy so sánh cũ/mới.
- FR-1.3 (P0) HR thêm/sửa/ngưng hồ sơ; nhập hàng loạt từ file Excel mẫu, báo lỗi theo từng dòng.
- FR-1.4 (P0) Kiểm tra hợp lệ: CCCD đúng 12 chữ số và không trùng; SDT di động Việt Nam 10 số.
- FR-1.5 (P0) Mỗi nhân viên có 0–n thân nhân; đánh dấu thân nhân đang được đóng BHYT.
- FR-1.6 (P1) Cảnh báo CCCD sắp hết hạn (trước 60 ngày) và hồ sơ thiếu trường bắt buộc.
- FR-1.7 (P0) Lịch sử thay đổi hồ sơ (ai sửa, lúc nào, giá trị cũ → mới).
- FR-1.8 (P1) Trang hồ sơ tổng hợp 1 nhân viên: đoàn thể, chuyến công tác, thành tích, xếp loại 12 tháng, số lần đi trễ.
| Dữ liệu cá nhân |
| CCCD, ảnh CCCD, thông tin thân nhân và thông tin Đảng viên phải được mã hóa khi lưu, che một phần khi hiển thị (vd. 0790****1234), ghi nhật ký mỗi lần xem đầy đủ. Tuân thủ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP (hiệu lực 01/01/2026). |

### 5.3 M2 — Phân loại đoàn thể
- FR-2.1 (P0) Danh mục 4 tổ chức: Đoàn Thanh niên, Hội Phụ nữ, Đảng Cộng sản Việt Nam (Đảng viên), Công đoàn; ADMIN thêm được tổ chức khác (vd. Hội Cựu chiến binh).
- FR-2.2 (P0) Một nhân viên thuộc nhiều tổ chức; mỗi tư cách thành viên có: ngày gia nhập, chi đoàn/chi bộ/tổ công đoàn, chức vụ trong tổ chức, trạng thái (Đang sinh hoạt / Chuyển sinh hoạt / Đã trưởng thành / Ra khỏi tổ chức), ngày kết thúc.
- FR-2.3 (P0) Trường riêng cho Đảng viên: ngày vào Đảng, ngày chính thức, số thẻ Đảng viên; chỉ người có party.view thấy.
- FR-2.4 (P1) Quy tắc gợi ý: Đoàn viên đủ 30 tuổi → nhắc HR xét trưởng thành Đoàn; Hội Phụ nữ chỉ gán cho nhân viên nữ; Đảng viên dự bị quá 12 tháng chưa có ngày chính thức → nhắc.
- FR-2.5 (P0) Lọc danh sách nhân viên theo tổ chức (kết hợp nhiều điều kiện, vd. "Đoàn viên VÀ Công đoàn"), thống kê số lượng theo đơn vị, xuất Excel.
- FR-2.6 (P1) Cán bộ phụ trách từng tổ chức (Bí thư Đoàn, Chủ tịch Công đoàn…) được cấp quyền xem danh sách thành viên của tổ chức mình.
### 5.4 M3 — Công tác nước ngoài
- FR-3.1 (P0) HR tạo chuyến công tác: số/ngày quyết định cử, file quyết định, quốc gia (1–n), thành phố, mục đích, đơn vị mời/đối tác, ngày đi – ngày về dự kiến, nguồn kinh phí, danh sách người đi (1 đoàn nhiều người, có trưởng đoàn).
- FR-3.2 (P0) Hộ chiếu của nhân viên: số, loại (phổ thông/công vụ), ngày cấp, ngày hết hạn, nơi giữ hộ chiếu.
- FR-3.3 (P0) Trạng thái chuyến đi: Dự kiến → Đang công tác → Đã về → Đã báo cáo; hoặc Hủy. Hệ thống tự chuyển theo ngày đi/về; HR ghi ngày về thực tế.
- FR-3.4 (P0) Cảnh báo: hộ chiếu còn dưới 6 tháng hiệu lực tính từ ngày về; chưa nộp báo cáo sau 15 ngày kể từ ngày về; trùng lịch với chuyến khác.
- FR-3.5 (P0) Ngày đi công tác tự đánh dấu là "Công tác" trong bảng công, không tính đi trễ/vắng.
- FR-3.6 (P0) Nhân viên đi công tác nộp báo cáo kết quả (file đính kèm) trên hệ thống.
- FR-3.7 (P0) Dashboard "Đang ở nước ngoài hôm nay" và báo cáo theo quốc gia/năm/đơn vị; xuất Excel.
- FR-3.8 (P1) Gắn cờ nếu người đi là Đảng viên để HR kiểm tra thủ tục với cấp ủy (chỉ hiển thị cho người có party.view).
### 5.5 M4 — Thi đua khen thưởng
- FR-4.1 (P0) Danh mục danh hiệu/hình thức có sẵn: Chiến sĩ thi đua (cơ sở), Lao động tiên tiến, Gia đình Tân Cảng, Khen thưởng 6 tháng đầu năm. Mỗi loại có chu kỳ (Năm / 6 tháng / Đột xuất) và đối tượng (Cá nhân / Hộ gia đình). ADMIN thêm được loại mới.
- FR-4.2 (P0) Ghi nhận thành tích: nhân viên, danh hiệu, đợt (năm hoặc 6T đầu năm YYYY), số/ngày quyết định, cấp khen, tiền thưởng, file quyết định, ghi chú.
- FR-4.3 (P0) Nhập hàng loạt 1 quyết định cho nhiều người (chọn danh sách hoặc từ file Excel).
- FR-4.4 (P0) Mỗi nhân viên chỉ có tối đa 1 bản ghi cùng danh hiệu trong cùng đợt.
- FR-4.5 (P1) Danh sách gợi ý đủ điều kiện xét, dựa trên xếp loại tháng (M5): tiêu chí cấu hình được, mặc định "không có tháng loại C và ≥ 6 tháng loại A" cho Khen thưởng 6 tháng và "đủ 12 tháng, không tháng C" cho LĐTT. Chiến sĩ thi đua yêu cầu đã đạt LĐTT cùng năm. HR quyết định cuối cùng.
- FR-4.6 (P0) Nhân viên xem lịch sử thành tích của mình; HR xem theo người/đơn vị/năm, xuất Excel.
### 5.6 M5 — Xếp loại nhân sự theo tháng (A/B/C)
- FR-5.1 (P0) Ngày 1 hằng tháng hệ thống mở kỳ xếp loại tháng trước cho toàn bộ nhân viên đang làm việc; người xếp loại = quản lý trực tiếp (trưởng bộ phận do LEADER xếp).
- FR-5.2 (P0) Quản lý chọn A/B/C cho từng người, ghi nhận xét; loại C bắt buộc ghi lý do. Có thao tác "áp gợi ý cho tất cả" rồi sửa từng người.
- FR-5.3 (P0) Gợi ý xếp loại từ dữ liệu công: số lần đi trễ không được chấp nhận, số ngày vắng không phép, cảnh báo đang có. Quy tắc mặc định (cấu hình được): ≥ 3 lần trễ không chấp nhận → tối đa B; ≥ 5 lần hoặc có ngày vắng không phép → C. Quản lý được xếp khác gợi ý nhưng phải ghi lý do.
- FR-5.4 (P0) Hạn xếp loại: ngày 5 tháng sau (cấu hình được). Email nhắc quản lý ngày 3 và ngày 5; quá hạn → HR thấy danh sách bộ phận chưa nộp.
- FR-5.5 (P0) Trạng thái kỳ: Đang mở → Quản lý đã nộp (theo bộ phận) → HR đã chốt (khóa). Sau khi khóa chỉ HR mở lại được, bắt buộc ghi lý do.
- FR-5.6 (P0) Nhân viên xem xếp loại của mình sau khi HR chốt (không thấy trước), kèm nhận xét.
- FR-5.7 (P0) Báo cáo tỷ lệ A/B/C theo đơn vị/tháng; bảng 12 tháng của từng người; xuất Excel theo mẫu nộp cấp trên.
- FR-5.8 (P1) Giới hạn tỷ lệ loại A theo bộ phận (vd. ≤ 30%) — chỉ cảnh báo, không chặn.
### 5.7 M6 — Chấm công và đi trễ
| Quy tắc then chốt |
| Một lượt đi trễ chỉ được tạo khi: ngày đó là ngày làm việc theo ca của nhân viên, không có nghỉ có phép / công tác / nghỉ lễ, và giờ vào đầu tiên > giờ vào ca + thời gian ân hạn. Mail giải trình gửi đúng 1 lần cho mỗi lượt (idempotent), kể cả khi file chấm công được nhập lại. |

#### 5.7.1 Dữ liệu chấm công
- FR-6.1 (P0) HR nhập file Excel/CSV xuất từ máy chấm công (mã NV/mã chấm công, ngày, giờ). Hỗ trợ ánh xạ cột lưu lại được; xem trước và báo lỗi theo dòng trước khi ghi.
- FR-6.2 (P0) Nhập lại cùng khoảng ngày không tạo bản ghi trùng.
- FR-6.3 (P0) Ca làm việc cấu hình được (giờ vào, giờ ra, nghỉ trưa, ngày trong tuần, ân hạn); gán ca theo đơn vị hoặc từng người. Mặc định: 07:30–16:30, ân hạn 5 phút, Thứ 2–Thứ 6 (giả định, cần xác nhận).
- FR-6.4 (P0) Lịch nghỉ lễ, ngày nghỉ có phép (HR nhập), ngày công tác (từ M3) được loại trừ khi tính trễ.
- FR-6.5 (P0) Bảng công tháng của nhân viên: giờ vào/ra từng ngày, số phút trễ, trạng thái giải trình, ngày công bù.
#### 5.7.2 Giải trình đi trễ
- FR-6.6 (P0) Sau mỗi lần nhập, hệ thống tạo lượt đi trễ và đưa email vào hàng đợi gửi nhân viên: ngày, giờ vào, số phút trễ, số lần trễ trong tháng, hạn giải trình, nút "Giải trình ngay".
- FR-6.7 (P0) Nhân viên chọn nhóm lý do (Ốm đau, Việc gia đình, Giao thông/sự cố, Làm việc bên ngoài theo phân công, Quên chấm công, Khác), nhập nội dung (≥ 10 ký tự), đính kèm minh chứng tùy chọn.
- FR-6.8 (P0) Hạn giải trình: 2 ngày làm việc kể từ lúc gửi mail. Nhắc lại 1 lần sau 1 ngày làm việc nếu chưa giải trình. Quá hạn → trạng thái "Không giải trình", tính như không được chấp nhận.
- FR-6.9 (P0) Quản lý nhận email + mục trong hộp việc; duyệt Chấp nhận / Không chấp nhận (bắt buộc ghi chú khi từ chối); duyệt hàng loạt. Nhân viên nhận email kết quả.
- FR-6.10 (P0) Chấp nhận → lượt trễ không tính vào ngưỡng cảnh báo và gợi ý xếp loại (vẫn lưu lịch sử).
- FR-6.11 (P1) Giải trình "Quên chấm công" cho phép nhập giờ vào thực tế; khi được chấp nhận, giờ này thay cho giờ máy chấm công.
#### 5.7.3 Cảnh báo đi trễ quá nhiều
| Mức | Điều kiện mặc định (cấu hình được) | Hành động |
| Mức 1 — Nhắc nhở | 3 lượt trễ không được chấp nhận trong tháng | Email nhân viên, CC quản lý; hiện huy hiệu cảnh báo trên hồ sơ |
| Mức 2 — Cảnh báo | 5 lượt trong tháng, hoặc tổng phút trễ ≥ 120 phút | Email nhân viên + quản lý + HR; gợi ý xếp loại tối đa C |
| Mức 3 — Lặp lại | Đạt Mức 2 trong 2 tháng liên tiếp | Email HR + LEADER; đưa vào danh sách xem xét kỷ luật |

- FR-6.12 (P0) Mỗi mức chỉ gửi 1 lần/người/tháng; ngưỡng tính lại khi một giải trình được chấp nhận sau đó (không thu hồi mail đã gửi).
- FR-6.13 (P0) Danh sách cảnh báo trong tháng cho quản lý (đơn vị mình) và HR (toàn đơn vị).
### 5.8 M7 — Đăng ký ngày công bù
- FR-7.1 (P0) Nhân viên tạo đăng ký công bù: ngày/giờ cần bù (ngày nghỉ, giờ trễ hoặc về sớm), ngày và khung giờ sẽ làm bù (1–n buổi), nội dung công việc, file kế hoạch đính kèm bắt buộc (PDF/DOCX/XLSX, ≤ 10 MB).
- FR-7.2 (P0) Ngày làm bù phải nằm trong vòng 30 ngày kể từ ngày cần bù và trước hạn chốt công tháng (cấu hình được); không trùng ca làm việc thường.
- FR-7.3 (P0) Quản lý duyệt / từ chối / yêu cầu bổ sung kế hoạch. Nhân viên sửa và gửi lại khi bị yêu cầu bổ sung.
- FR-7.4 (P0) Sau ngày làm bù, hệ thống đối chiếu dữ liệu chấm công thực tế: đủ giờ → "Đã bù" và cộng công; thiếu giờ → "Bù thiếu", quản lý xác nhận thủ công.
- FR-7.5 (P0) Lượt trễ đã được bù đủ không tính vào ngưỡng cảnh báo (giống giải trình được chấp nhận).
- FR-7.6 (P1) Nhân viên hủy đăng ký khi chưa được duyệt.
### 5.9 M8 — Báo cáo và dashboard
- FR-8.1 (P0) Dashboard theo vai trò: nhân viên (việc cần làm, số lần trễ, xếp loại gần nhất); quản lý (hộp việc, cảnh báo đơn vị, tiến độ xếp loại); HR/LEADER (sĩ số, đoàn thể, đang ở nước ngoài, A/B/C, top đi trễ).
- FR-8.2 (P0) Báo cáo xuất Excel: danh sách nhân sự theo bộ lọc; danh sách đoàn thể; sổ công tác nước ngoài; danh sách khen thưởng; bảng xếp loại tháng; thống kê đi trễ & giải trình; công bù.
- FR-8.3 (P1) Mẫu xuất Excel theo biểu mẫu báo cáo cấp trên (đơn vị cung cấp mẫu).
### 5.10 M9 — Quản trị hệ thống
- FR-9.1 (P0) Cây đơn vị (phòng/ban/đội, nhiều cấp), gán quản lý cho từng đơn vị.
- FR-9.2 (P0) Quản lý tài khoản, vai trò, quyền bổ sung; khóa tài khoản khi nhân viên nghỉ việc (giữ dữ liệu).
- FR-9.3 (P0) Cấu hình: ca làm việc, ân hạn, lịch nghỉ lễ, hạn giải trình, ngưỡng cảnh báo 3 mức, hạn xếp loại, quy tắc gợi ý A/B/C, tiêu chí gợi ý thi đua, danh mục danh hiệu, nhóm lý do.
- FR-9.4 (P0) Mẫu email chỉnh sửa được (tiêu đề, nội dung có biến {{ho_ten}}, {{ngay}}, {{so_phut}}, {{han_giai_trinh}}, {{link}}); nhật ký gửi mail và gửi lại khi lỗi.
- FR-9.5 (P0) Nhật ký kiểm toán: đăng nhập, xem dữ liệu nhạy cảm, mọi thao tác tạo/sửa/xóa/duyệt.
## 6. Kiến trúc hệ thống
### 6.1 Tổng quan
IE là ứng dụng web một khối (monolith) dùng Next.js cho cả giao diện và API, PostgreSQL làm cơ sở dữ liệu duy nhất, và một tiến trình worker riêng chạy job nền (gửi mail, tính đi trễ, nhắc hạn). Một đơn vị, một cơ sở dữ liệu — không multi-tenant. Triển khai bằng Docker trên máy chủ nội bộ hoặc VPS trong nước.
| Đề xuất stack |
| Next.js (App Router, TypeScript) cho giao diện + Route Handlers/Server Actions; PostgreSQL làm CSDL và hàng đợi job (pg-boss) — không cần Redis; Prisma ORM; better-auth cho đăng nhập; Nodemailer qua SMTP nội bộ/M365; lưu file trên ổ đĩa máy chủ (Docker volume). Phiên bản cụ thể chốt ở tab Tech Stack. |

### 6.2 Các tầng
| Tầng | Công nghệ | Lý do |
| Giao diện | Next.js App Router + React, Tailwind CSS + shadcn/ui | Một codebase TypeScript; component sẵn có cho form/bảng dày đặc |
| API | Route Handlers + Server Actions, kiểm tra đầu vào bằng Zod | Không cần server riêng; cùng schema validate cho form và API |
| CSDL | PostgreSQL | Quan hệ phức tạp (nhân viên–đơn vị–đoàn thể–kỳ xếp loại), phù hợp yêu cầu đã chọn |
| ORM / migration | Prisma | Migration có phiên bản, type an toàn |
| Đăng nhập | better-auth (email/mật khẩu + Microsoft Entra ID tuỳ chọn) | Hỗ trợ cả mật khẩu nội bộ và SSO M365 |
| Job nền | pg-boss (hàng đợi trên PostgreSQL) + worker Node.js | Retry, lịch cron, không thêm hạ tầng |
| Email | Nodemailer + SMTP | Dùng mail server sẵn có của đơn vị |
| File | Ổ đĩa máy chủ (Docker volume) qua lớp storage | Dữ liệu không rời máy chủ; tải qua API có kiểm tra quyền |
| Excel | ExcelJS | Đọc file máy chấm công, xuất báo cáo theo mẫu |
| Triển khai | Docker Compose (web, worker, postgres) + Nginx | Chạy on-premise, dữ liệu cá nhân không ra khỏi đơn vị |

### 6.3 Thực thể dữ liệu chính
| Thực thể | Trường chính |
| org_units | id, parent_id, code, name, manager_employee_id |
| employees | id, code, full_name, dob, gender, org_unit_id, position, phone, email, hire_date, status |
| employee_identity | employee_id, cccd_enc, issue_date, issue_place, expiry_date, permanent/current address |
| dependents | id, employee_id, full_name, relation, dob, id_number_enc, health_insurance_no, insured_from/to |
| profile_change_requests | id, employee_id, field_group, old/new (JSONB), status, reviewed_by |
| organizations / memberships | tổ chức đoàn thể; employee_id, organization_id, joined_on, cell_name, role, status, party fields |
| passports / overseas_trips / trip_members | hộ chiếu; chuyến công tác; người tham gia + báo cáo |
| award_types / awards | danh mục danh hiệu; employee_id, award_type_id, period, decision_no, decision_date, amount |
| rating_periods / monthly_ratings | kỳ tháng (YYYY-MM, trạng thái); employee_id, grade (A/B/C), suggested_grade, note, rated_by |
| shifts / holidays / leaves | ca làm việc; ngày lễ; nghỉ có phép |
| attendance_imports / attendance_records | lô nhập file; employee_id, work_date, first_in, last_out |
| late_incidents / late_explanations | lượt trễ (minutes_late, status); giải trình (reason, content, decision) |
| late_warnings | employee_id, month, level (1/2/3), sent_at |
| makeup_requests / makeup_sessions | đăng ký công bù + file kế hoạch; buổi làm bù + kết quả đối chiếu |
| email_outbox / audit_logs / settings | hàng đợi mail; nhật ký; cấu hình |

Chi tiết cột, khóa, ràng buộc ở tab Backend Schema.
### 6.4 Job nền
| Job | Lịch | Việc làm |
| process-attendance-import | Ngay sau mỗi lần nhập | Tính lượt trễ, tạo mail giải trình, đối chiếu buổi công bù |
| send-email | Liên tục | Gửi từ email_outbox, retry 3 lần (1, 5, 30 phút) |
| explanation-reminder / expire | Mỗi giờ trong giờ hành chính | Nhắc giải trình; chuyển quá hạn → Không giải trình |
| evaluate-late-warnings | Sau mỗi lần xử lý trễ/duyệt | Kiểm tra ngưỡng 3 mức, gửi cảnh báo |
| open-rating-period / rating-reminders | 00:05 ngày 1; 08:00 ngày 3 và 5 | Mở kỳ xếp loại + tính gợi ý; nhắc quản lý |
| daily-alerts | 07:00 hằng ngày | CCCD/hộ chiếu sắp hết hạn, báo cáo công tác quá hạn, chuyển trạng thái chuyến đi, Đoàn viên đủ 30 tuổi |

### 6.5 Yêu cầu bảo mật
- Phân quyền kiểm tra ở server cho mọi truy vấn (lọc theo phạm vi đơn vị), không dựa vào ẩn nút ở giao diện.
- Số CCCD, số định danh thân nhân, thông tin Đảng viên mã hóa AES-256-GCM ở tầng ứng dụng; khóa lưu trong biến môi trường/secret, không trong CSDL. Lưu thêm hash để kiểm tra trùng.
- File (ảnh CCCD, quyết định, kế hoạch bù) chỉ tải qua API /api/files/[id] có kiểm tra quyền; ảnh CCCD được mã hóa trên đĩa.
- Mật khẩu băm scrypt (mặc định của better-auth); HTTPS bắt buộc; cookie HttpOnly, Secure, SameSite=Lax.
- Nhật ký kiểm toán không sửa/xóa được từ giao diện; lưu ≥ 5 năm.
- Sao lưu CSDL hằng ngày, giữ 30 bản; bản sao lưu cũng được mã hóa.
## 7. Luồng người dùng chính
### 7.1 Vòng lặp tháng: chấm công → giải trình → xếp loại → chốt
| # | Tác nhân | Hành động |
| 1 | HR | Nhập file chấm công (hằng ngày hoặc hằng tuần), xem trước, xác nhận |
| 2 | Hệ thống | Tính lượt đi trễ (loại trừ nghỉ phép, công tác, nghỉ lễ), gửi mail yêu cầu giải trình |
| 3 | Nhân viên | Bấm link trong mail, chọn lý do, gửi giải trình — hoặc đăng ký ngày công bù kèm kế hoạch |
| 4 | Quản lý | Duyệt giải trình / công bù trong hộp việc |
| 5 | Hệ thống | Cập nhật số lượt trễ tính ngưỡng, gửi cảnh báo mức 1/2/3 nếu đạt |
| 6 | Hệ thống | Ngày 1 tháng sau: mở kỳ xếp loại, tính gợi ý A/B/C cho từng người |
| 7 | Quản lý / LEADER | Xếp loại A/B/C trước ngày 5, nộp theo bộ phận |
| 8 | HR | Kiểm tra bộ phận chưa nộp, chốt kỳ (khóa), xuất báo cáo |
| 9 | Nhân viên | Xem xếp loại tháng và nhận xét |

### 7.2 Luồng đi trễ → giải trình
- Lượt trễ tạo với trạng thái Chờ giải trình; mail gửi ngay, hạn = +2 ngày làm việc.
- Sau 1 ngày làm việc chưa giải trình → gửi nhắc 1 lần.
- Nhân viên gửi → Chờ duyệt; quản lý nhận mail.
- Quản lý duyệt → Được chấp nhận (không tính ngưỡng) hoặc Không chấp nhận (tính ngưỡng).
- Quá hạn không giải trình → Không giải trình (tính ngưỡng).
- Lượt trễ được bù đủ giờ qua M7 → Đã bù (không tính ngưỡng).
- Sau mỗi lần chuyển trạng thái, job evaluate-late-warnings kiểm tra ngưỡng của tháng.
### 7.3 Luồng ngày công bù
| # | Tác nhân | Hành động |
| 1 | Nhân viên | Tạo đăng ký: chọn ngày/giờ cần bù, buổi làm bù, nội dung, đính kèm file kế hoạch |
| 2 | Quản lý | Duyệt / từ chối / yêu cầu bổ sung |
| 3 | Nhân viên | Làm bù và chấm công bình thường vào ngày đã đăng ký |
| 4 | Hệ thống | Khi nhập chấm công ngày đó: đối chiếu giờ thực tế với khung đăng ký → Đã bù / Bù thiếu |
| 5 | Quản lý | Xác nhận thủ công các trường hợp Bù thiếu |

### 7.4 Luồng công tác nước ngoài
- HR tạo chuyến từ quyết định đã ký → hệ thống kiểm tra hộ chiếu và trùng lịch → trạng thái Dự kiến.
- Đến ngày đi → Đang công tác; các ngày này đánh dấu Công tác trong bảng công.
- Đến ngày về → Đã về; nhân viên nhận mail nộp báo cáo trong 15 ngày.
- Nộp báo cáo → Đã báo cáo. Quá hạn → cảnh báo HR.
### 7.5 Luồng xét thi đua cuối đợt
- HR chọn đợt (6 tháng đầu năm hoặc cả năm) và danh hiệu → hệ thống lọc danh sách đủ điều kiện từ xếp loại tháng.
- HR xuất danh sách đề cử → Hội đồng thi đua xét ngoài hệ thống.
- Có quyết định → HR nhập hàng loạt thành tích kèm file quyết định → nhân viên thấy trong hồ sơ.
## 8. Triển khai và vận hành
Mục Pricing của mẫu không áp dụng vì IE là phần mềm nội bộ; thay bằng kế hoạch đưa vào sử dụng.
### 8.1 Môi trường
| Môi trường | Mục đích | Dữ liệu |
| Development | Máy dev, Docker Compose | Dữ liệu giả (seed) |
| Staging | Nghiệm thu với HR và 1–2 bộ phận thí điểm | Dữ liệu thật đã che CCCD/SDT |
| Production | Máy chủ nội bộ của đơn vị | Dữ liệu thật |

### 8.2 Kế hoạch đưa vào sử dụng
| Giai đoạn | Nội dung |
| 1. Chuyển đổi dữ liệu | Nhập hồ sơ, đoàn thể, khen thưởng từ file Excel hiện có bằng chức năng nhập hàng loạt; HR rà soát lỗi |
| 2. Thí điểm | 1 tháng với 1–2 bộ phận: chấm công, giải trình, xếp loại song song với cách làm cũ |
| 3. Nhân viên tự rà soát hồ sơ | Gửi mail kích hoạt tài khoản; nhân viên kiểm tra và bổ sung SDT/CCCD/thân nhân trong 2 tuần |
| 4. Toàn đơn vị | Bật mail tự động và cảnh báo cho tất cả; dừng file Excel xếp loại |

| Lưu ý khi bật mail tự động |
| Lần nhập chấm công đầu tiên có thể chứa dữ liệu nhiều tuần trước. Có công tắc "Ngày bắt đầu tính đi trễ" trong cấu hình: lượt trễ trước ngày này không tạo mail, tránh gửi hàng trăm mail cùng lúc. |

### 8.3 Vận hành
- ADMIN theo dõi hàng đợi mail (đã gửi / lỗi / đang chờ) và trạng thái job trên trang quản trị.
- Hướng dẫn sử dụng ngắn cho từng vai trò (1 trang mỗi vai trò), gắn link trong menu Trợ giúp.
- Đầu mối hỗ trợ: HR cho nghiệp vụ, CNTT cho tài khoản và lỗi hệ thống.
## 9. Yêu cầu phi chức năng
| Yêu cầu | Mục tiêu |
| Hiệu năng | Trang tải < 2 giây trong mạng nội bộ; danh sách 2.000 nhân viên phân trang < 1 giây; nhập 1 tháng chấm công của 2.000 người (~44.000 dòng) xử lý < 2 phút |
| Email | Mail giải trình gửi trong 10 phút sau khi nhập; giới hạn tốc độ gửi cấu hình được (mặc định 30 mail/phút) để không bị SMTP chặn |
| Sẵn sàng | 99% trong giờ hành chính; bảo trì ngoài giờ |
| Quy mô | Tới 3.000 nhân viên, 200 người dùng đồng thời |
| Bảo mật | Theo mục 6.5; tuân thủ Luật BVDLCN 91/2025/QH15 và NĐ 356/2025/NĐ-CP |
| Lưu trữ | Hồ sơ, khen thưởng, xếp loại: lưu vĩnh viễn khi còn quan hệ lao động; dữ liệu chấm công thô: 5 năm (cần xác nhận quy định lưu trữ của đơn vị) |
| Trình duyệt | Chrome, Edge, Firefox, Safari (2 phiên bản mới nhất); Safari iOS và Chrome Android cho luồng giải trình |
| Thiết bị | Màn hình giải trình, công bù, hồ sơ cá nhân dùng tốt ở chiều rộng 360px |
| Ngôn ngữ | Tiếng Việt; định dạng ngày dd/mm/yyyy, múi giờ Asia/Ho_Chi_Minh cho mọi phép tính giờ |
| Truy cập | WCAG 2.1 AA cho các luồng chính |

## 10. Chỉ số thành công
### 10.1 Chỉ số chính
| North Star |
| Số ngày làm việc từ hạn xếp loại của quản lý (ngày 5) đến khi HR chốt xong công + xếp loại toàn đơn vị. Baseline đo ở tháng thí điểm (ước tính ~5 ngày). Mục tiêu: ≤ 1 ngày sau 3 tháng vận hành toàn đơn vị. |

### 10.2 Chỉ số phụ
| Chỉ số | Cách đo | Mục tiêu (3 tháng) |
| Giải trình đúng hạn | % lượt trễ có giải trình trước hạn 2 ngày làm việc | ≥ 90% |
| Quản lý xử lý kịp thời | % giải trình/công bù được duyệt trong 3 ngày làm việc | ≥ 95% |
| Xếp loại đúng hạn | % bộ phận nộp xếp loại trước ngày 5 | ≥ 90% |
| Hồ sơ đầy đủ | % nhân viên đủ SDT, CCCD, địa chỉ thường trú, mã BHXH | ≥ 98% |
| Giảm đi trễ | Số lượt trễ bình quân/người/tháng so với tháng đầu | Giảm ≥ 30% |
| Mail gửi thành công | % mail ở trạng thái đã gửi / tổng | ≥ 99% |
| Báo cáo công tác nước ngoài | % chuyến đi có báo cáo trong 15 ngày sau khi về | ≥ 95% |
| Thi đua từ hệ thống | Danh sách đề cử xuất từ IE, không tổng hợp tay | 100% đợt xét |

## 11. Lộ trình sau v1 (ngoài phạm vi)
Các tính năng dưới đây không làm trong v1 nhưng kiến trúc v1 không được chặn đường cho chúng.
| Tính năng | Ghi chú |
| Đồng bộ trực tiếp máy chấm công | Thiết kế attendance_imports có trường source (file/api) từ v1 |
| Quản lý nghỉ phép đầy đủ | Xin nghỉ, duyệt, tính phép năm; v1 chỉ có bảng leaves do HR nhập |
| Trình ký quyết định trên hệ thống | Cử đi nước ngoài, khen thưởng; có thể tích hợp chữ ký số |
| Thông báo Zalo OA / Microsoft Teams | Bảng email_outbox đổi thành notification_outbox với kênh |
| Ứng dụng di động / PWA | Web responsive đủ cho v1 |
| Tính lương, kê khai BHXH | Chỉ xuất dữ liệu nguồn |
| Đánh giá KPI chi tiết | Xếp loại A/B/C có thể mở rộng thành bộ tiêu chí chấm điểm |
| Hồ sơ đầy đủ theo mẫu 2C | Quá trình công tác, đào tạo, kỷ luật |

## 12. Thuật ngữ và giả định
### 12.1 Thuật ngữ
| Thuật ngữ | Định nghĩa |
| Lượt đi trễ | Một ngày làm việc có giờ vào đầu tiên muộn hơn giờ vào ca + ân hạn |
| Ân hạn | Số phút cho phép sau giờ vào ca mà không tính trễ |
| Lượt trễ tính ngưỡng | Lượt trễ có trạng thái Không chấp nhận hoặc Không giải trình |
| Ngày công bù | Buổi làm việc ngoài ca để bù giờ trễ/vắng, phải có kế hoạch đính kèm và được duyệt |
| Kỳ xếp loại | Một tháng dương lịch cần xếp loại A/B/C, có trạng thái Đang mở / Đã chốt |
| Đoàn thể | Đoàn Thanh niên, Hội Phụ nữ, Đảng, Công đoàn và các tổ chức ADMIN thêm |
| Đợt thi đua | Năm YYYY hoặc 6 tháng đầu năm YYYY |
| Phạm vi đơn vị | Đơn vị một quản lý phụ trách, gồm mọi đơn vị con trong cây |

### 12.2 Giả định cần đơn vị xác nhận
Các con số sau là giả định khi soạn PRD, chưa dựa trên quy chế của đơn vị. Tất cả đều cấu hình được, nhưng giá trị mặc định cần chốt trước khi làm Phase 1.
- Quy mô nhân sự và cơ cấu đơn vị (ước tính 300–2.000 người)
- Giờ làm việc, ca, ân hạn (giả định 07:30–16:30, 5 phút, T2–T6); có làm Thứ 7/ca kíp không?
- Định dạng file xuất từ máy chấm công (hãng, mẫu file)
- Hạn giải trình (giả định 2 ngày làm việc) và người duyệt (quản lý trực tiếp)
- Ngưỡng cảnh báo 3 mức (giả định 3 / 5 lượt / 2 tháng liên tiếp)
- Tiêu chí xếp loại A/B/C và hạn nộp (giả định ngày 5)
- Tiêu chí Gia đình Tân Cảng, Khen thưởng 6 tháng, LĐTT, CSTĐ theo quy chế thi đua của đơn vị
- Thời hạn nộp báo cáo sau chuyến công tác (giả định 15 ngày)
- Quy định công bù: trong bao nhiêu ngày, ai duyệt, mẫu kế hoạch
- Hạ tầng: máy chủ nội bộ hay VPS; mail server (SMTP nội bộ hay M365); có dùng SSO M365 không
— Hết tài liệu —