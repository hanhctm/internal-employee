# Runbook vận hành — Internal Employee

Dành cho cán bộ CNTT của đơn vị. Các bước ghi **MANUAL** do CNTT thực hiện trên máy chủ thật; phần còn lại là lệnh có sẵn trong repo.
Mọi lệnh `docker compose` dưới đây chạy trong thư mục mã nguồn trên máy chủ, viết tắt:

```bash
alias iec='docker compose --env-file .env.production -f docker-compose.prod.yml'
```

## 1. Kiến trúc

| Service | Vai trò | Cổng | Dữ liệu |
|---|---|---|---|
| `nginx` | TLS, chuyển http→https, gzip, giới hạn upload 12 MB | 80, 443 (duy nhất mở ra ngoài) | chứng chỉ ở `${TLS_CERT_DIR}` |
| `web` | Next.js; khi khởi động tự chạy `prisma migrate deploy` | 3000 (chỉ trong mạng nội bộ compose) | volume `files` → `/data/files` |
| `worker` | job nền: gửi mail (30 mail/phút), nhập chấm công, nhắc hạn, cảnh báo, mở kỳ xếp loại, digest HR | — | volume `files` |
| `postgres` | PostgreSQL 17 | không mở cổng | volume `pgdata` |
| `backup` | 01:00 hằng ngày: `pg_dump` + nén `/data/files` → mã hóa `age` → giữ 30 bản | — | `${BACKUP_DIR}` |

`web` và `worker` dùng chung một image (`docker/Dockerfile`, Node 24 Alpine, chạy bằng user `node`, TZ Asia/Ho_Chi_Minh). Lệnh của image: `web`, `worker`, `seed`, `migrate` (xem `docker/entrypoint.sh`).

## 2. Chuẩn bị máy chủ (MANUAL)

1. **Máy chủ**: Linux 64-bit (Ubuntu 24.04 LTS hoặc tương đương), ≥ 4 vCPU, 8 GB RAM, 100 GB ổ dữ liệu + ổ/thư mục sao lưu riêng. Cài Docker Engine + Docker Compose plugin, bật `systemctl enable --now docker` (container tự chạy lại sau khi khởi động máy nhờ `restart: unless-stopped`). Đồng bộ giờ (chrony/NTP).
2. **Tường lửa**: chỉ mở 80/443 từ mạng nội bộ; SSH chỉ từ máy quản trị.
3. **DNS nội bộ**: tạo bản ghi, ví dụ `nhansu.donvi.vn` → IP máy chủ.
4. **Chứng chỉ TLS** của đơn vị (hoặc CA nội bộ) cho tên miền trên: đặt `fullchain.pem` và `privkey.pem` vào thư mục `${TLS_CERT_DIR}` (mặc định `./certs`), `chmod 600 privkey.pem`. Sửa `server_name` trong `docker/nginx.conf` thành tên miền. Nếu dùng IPv6, thêm `listen [::]:80;` và `listen [::]:443 ssl;`.
5. **Tài khoản SMTP** của đơn vị cho địa chỉ gửi (vd. `noreply@donvi.vn`): nhờ quản trị mail cấu hình SPF/DKIM cho tên miền gửi để mail không vào spam; ghi giới hạn gửi/phút của máy chủ mail vào `EMAIL_RATE_PER_MINUTE` (trần cứng; ADMIN chỉnh tốc độ thực tế ở Quản trị › Quy tắc nhưng không vượt trần này).
6. **Máy build** cần truy cập `registry.npmjs.org`, `dl-cdn.alpinelinux.org`, `binaries.prisma.sh` và Docker Hub. Nếu máy chủ không ra Internet: build trên máy khác rồi chuyển image bằng `docker save | docker load` (mục 5.3).
7. **Tạo `.env.production`** (quyền 600, không commit):
   ```bash
   cp .env.production.example .env.production && chmod 600 .env.production
   openssl rand -base64 32   # BETTER_AUTH_SECRET
   openssl rand -base64 32   # DATA_ENCRYPTION_KEY
   openssl rand -base64 32   # DATA_HASH_PEPPER
   openssl rand -base64 24   # POSTGRES_PASSWORD (ghi cả vào DATABASE_URL)
   ```
   Điền `APP_URL`/`BETTER_AUTH_URL` = `https://<tên miền>`, SMTP, `NEXT_PUBLIC_ORG_NAME`, `BACKUP_DIR`.
8. **Sao lưu khóa ngoại tuyến ở 2 nơi** (két sắt CNTT + phòng Nhân sự/Lãnh đạo), trên giấy hoặc USB mã hóa: `DATA_ENCRYPTION_KEY`, `DATA_HASH_PEPPER`, và khóa bí mật `age` của bản sao lưu. **Mất `DATA_ENCRYPTION_KEY` = mất vĩnh viễn số CCCD, thông tin Đảng viên, ảnh CCCD** — bản sao lưu không cứu được.
9. **Khóa mã hóa bản sao lưu** (trên máy quản trị, không trên máy chủ):
   ```bash
   age-keygen -o ie-backup-identity.txt     # khóa BÍ MẬT — cất ngoại tuyến (mục 8)
   # dòng "Public key: age1…" → BACKUP_AGE_RECIPIENT trong .env.production
   ```

## 3. Cài đặt lần đầu

```bash
git clone https://github.com/<tổ-chức>/internal-employee.git && cd internal-employee
git checkout v1.0.0                       # luôn triển khai theo tag
iec build                                 # image web/worker + backup
iec up -d postgres
iec run --rm web migrate                  # tạo bảng (16 migration)
iec run --rm web seed                     # danh mục, ca mặc định, quy tắc, 15 mẫu email, ADMIN đầu tiên
iec up -d                                 # web (migrate deploy) → worker, nginx, backup
curl -k https://nhansu.donvi.vn/api/health   # {"db":true,"worker":true,...}
```

Sau seed: **xóa `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` khỏi `.env.production`**, đăng nhập bằng tài khoản đó (bắt buộc đổi mật khẩu), rồi:
- ADMIN: Đơn vị (cây tổ chức + quản lý), Ca làm việc, Ngày lễ, Quy tắc (**Ngày bắt đầu tính đi trễ** = ngày bắt đầu thí điểm), Mẫu email (gửi thử), Người dùng (tạo tài khoản HR, cấp `pii.view`/`party.view` theo quyết định của đơn vị).
- Kiểm tra Nhật ký mail: mail gửi thử ở trạng thái “Đã gửi” và tới hộp thư công ty (không vào spam).

## 4. Vận hành hằng ngày

| Việc | Lệnh / nơi xem |
|---|---|
| Trạng thái | `iec ps` — mọi service `running`, web `healthy` |
| Sức khỏe | `GET /api/health` → 200 khi CSDL và worker (nhịp tim mỗi phút) đều sống; 503 kèm lý do khi không |
| Log | `iec logs -f --tail=200 web` (tương tự `worker`, `nginx`, `backup`); log xoay vòng 5 × 20 MB mỗi service |
| Dừng / chạy | `iec stop` / `iec start`; khởi động lại một service: `iec restart worker` |
| Hàng đợi mail | ADMIN › Nhật ký mail: đang chờ / đã gửi / lỗi; mail lỗi bấm **Gửi lại** sau khi sửa nguyên nhân (SMTP, địa chỉ) |
| Job nền | worker ghi `[worker/<job>]` vào log; lô nhập chấm công lỗi hiện trạng thái Lỗi + nút **Chạy lại** ở trang Nhập chấm công |
| Dung lượng | `df -h`, `docker system df`; dọn image cũ: `docker image prune` (sau khi đã chạy ổn bản mới) |

## 5. Cập nhật phiên bản

1. Đọc ghi chú phát hành / `docs/decisions.md` của tag mới.
2. Sao lưu ngay: `iec exec backup backup.sh` (mục 6).
3. Lấy mã và build:
   ```bash
   git fetch --tags && git checkout v1.1.0
   sed -i 's/^IE_IMAGE=.*/IE_IMAGE="internal-employee:1.1.0"/' .env.production
   iec build web backup
   ```
4. Áp dụng: `iec up -d` — web mới chạy `prisma migrate deploy` trước khi nhận request; worker khởi động lại sau khi web healthy.
5. Kiểm tra `/api/health`, đăng nhập, mở Tổng quan, `iec logs --tail=100 web worker`.
6. **Quay lại** nếu lỗi: `git checkout <tag cũ>`, đặt lại `IE_IMAGE` cũ, `iec up -d`. Nếu bản mới đã chạy migration không tương thích ngược → khôi phục bản sao lưu ở bước 2 (mục 7).

### 5.3 Máy chủ không ra Internet
```bash
# máy build
docker build -f docker/Dockerfile -t internal-employee:1.1.0 --build-arg NEXT_PUBLIC_ORG_NAME="Tên đơn vị" .
docker build -f docker/backup/Dockerfile -t internal-employee-backup:latest .
docker save internal-employee:1.1.0 internal-employee-backup:latest postgres:17-alpine nginx:stable-alpine | gzip > ie-1.1.0.tar.gz
# máy chủ
gunzip -c ie-1.1.0.tar.gz | docker load && iec up -d --no-build
```

## 6. Sao lưu

- Tự động: container `backup` chạy `backup.sh` lúc `BACKUP_CRON` (mặc định 01:00): `pg_dump --format=custom` + `tar` thư mục `/data/files` + `MANIFEST` + `SHA256SUMS` → một file `ie-YYYYmmdd-HHMMSS.tar.age` (mã hóa bằng khóa công khai `BACKUP_AGE_RECIPIENT`) trong `${BACKUP_DIR}`; giữ `BACKUP_KEEP` (30) bản mới nhất.
- Chạy tay: `iec exec backup backup.sh`.
- Kiểm tra: `iec logs backup` có dòng `[backup] … OK …` mỗi ngày; `ls -lh ${BACKUP_DIR}`.
- **MANUAL**: chép `${BACKUP_DIR}` ra nơi lưu thứ hai (NAS/ổ ngoài, khác máy chủ) hằng tuần; **thử khôi phục trên máy staging mỗi quý** (mục 7) và ghi lại kết quả.
- File sao lưu đã mã hóa; bên trong, cột nhạy cảm còn được mã hóa thêm bằng `DATA_ENCRYPTION_KEY` → khôi phục cần **cả** khóa `age` bí mật **và** `.env.production` có đúng `DATA_ENCRYPTION_KEY`/`DATA_HASH_PEPPER`.

## 7. Khôi phục sao lưu

```bash
iec stop web worker
iec run --rm -v /đường/dẫn/ie-backup-identity.txt:/run/secrets/age-identity:ro backup \
  restore.sh /backups/ie-20270115-010000.tar.age        # hỏi xác nhận, gõ YES
iec start web worker
```
`restore.sh` giải mã, kiểm tra SHA-256, khôi phục vào một CSDL tạm trước (bản hỏng không làm mất CSDL đang chạy), rồi thay CSDL chính và thư mục `/data/files`. Sau đó: `/api/health`, đăng nhập, kiểm tra vài hồ sơ (CCCD xem được đầy đủ với HR có `pii.view` → khóa mã hóa đúng). Thử khôi phục trên staging: dùng cùng lệnh trên máy staging với `.env.production` của staging nhưng **cùng `DATA_ENCRYPTION_KEY`/`DATA_HASH_PEPPER`** như production.

## 8. Xử lý sự cố

| Triệu chứng | Kiểm tra | Cách xử lý |
|---|---|---|
| `/api/health` 503, `worker: false` | `iec logs --tail=200 worker` | `iec restart worker`; nếu lỗi CSDL → xem `postgres` |
| Mail không tới | Nhật ký mail: trạng thái Lỗi + thông điệp | sửa SMTP trong `.env.production` → `iec up -d worker` → **Gửi lại**; mail vào spam → nhờ quản trị mail kiểm tra SPF/DKIM |
| Nhập dồn nhiều tuần gửi hàng trăm mail | Quy tắc › Ngày bắt đầu tính đi trễ | đặt ngày bắt đầu trước khi nhập dữ liệu cũ (lượt trễ trước ngày này không tạo mail) |
| Lô nhập chấm công “Lỗi” | thông điệp trong trang lô | sửa file theo thông điệp (cột, định dạng ngày) → **Chạy lại** hoặc nhập lại (nhập trùng không tạo lượt trễ/mail mới) |
| Web không lên sau cập nhật | `iec logs web` (lỗi migrate) | quay lại tag cũ (mục 5.6); không sửa tay bảng `_prisma_migrations` |
| Đầy ổ đĩa | `df -h`, `du -sh ${BACKUP_DIR}` | giảm `BACKUP_KEEP`, dọn image cũ, mở rộng ổ |
| ADMIN quên mật khẩu | — | “Quên mật khẩu” trên trang đăng nhập (mail đặt lại 30 phút); nếu mail hỏng: ADMIN khác hoặc HR xử lý tài khoản ở Người dùng |
| Tài khoản bị khóa 15 phút | sai mật khẩu 5 lần | chờ 15 phút hoặc dùng “Quên mật khẩu” |

## 9. Sự cố lộ lọt dữ liệu cá nhân

Áp dụng Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP. **MANUAL**: pháp chế đơn vị xác nhận thời hạn và mẫu thông báo hiện hành, ghi tên/điện thoại đầu mối vào bảng dưới trước khi đưa vào sử dụng.

| Vai trò | Người phụ trách (MANUAL) |
|---|---|
| Đầu mối xử lý sự cố (CNTT) | |
| Lãnh đạo phê duyệt thông báo | |
| Pháp chế / phụ trách bảo vệ dữ liệu cá nhân | |
| Phòng Nhân sự (thông báo người lao động) | |

Trình tự:
1. **Ngăn chặn** (ngay): khóa tài khoản liên quan (Người dùng › Khóa), thu hồi phiên (đổi `BETTER_AUTH_SECRET` + `iec up -d web` → mọi phiên đăng xuất), chặn truy cập từ ngoài nếu cần (tắt `nginx`).
2. **Giữ bằng chứng**: không xóa log; sao lưu ngay (`backup.sh`); xuất Nhật ký kiểm toán (ADMIN › Nhật ký kiểm toán › Xuất CSV) — ghi ai xem/xuất/sửa CCCD, hồ sơ, thông tin Đảng viên (`pii.view`, `party.view`, `export.*`); `iec logs nginx` cho IP truy cập.
3. **Đánh giá**: loại dữ liệu (CCCD, địa chỉ, thông tin Đảng viên là dữ liệu nhạy cảm), số người bị ảnh hưởng, thời điểm.
4. **Thông báo** cơ quan chuyên trách bảo vệ dữ liệu cá nhân (Bộ Công an) **trong thời hạn luật định** (quy định trước đây tại NĐ 13/2023 là 72 giờ kể từ khi phát hiện — pháp chế xác nhận thời hạn theo văn bản hiện hành), và thông báo người lao động bị ảnh hưởng qua phòng Nhân sự.
5. **Khắc phục**: nếu lộ `DATA_ENCRYPTION_KEY` → liên hệ nhóm phát triển để xoay khóa (giải mã bằng khóa cũ, mã hóa lại bằng khóa mới) trước khi mở lại hệ thống; đổi mật khẩu SMTP/CSDL nếu liên quan.
6. **Báo cáo sau sự cố** và cập nhật runbook.

## 10. Đưa vào sử dụng (PRD 8.2, Plan Phase 12)

| Bước | Việc | Người làm |
|---|---|---|
| Staging | Triển khai như mục 3 trên máy staging với dữ liệu thật **đã che** CCCD/SĐT; HR nghiệm thu theo kịch bản `docs/qa-phase11.md` mục 2 | CNTT + HR |
| Chuyển đổi dữ liệu | Theo thứ tự: (1) hồ sơ — Nhân viên › Nhập từ Excel (`/employees/import`); (2) đoàn thể — Đoàn thể › Nhập từ Excel (`/unions/import`, cần quyền xem Đảng viên để nhập tổ chức Đảng); (3) khen thưởng — Thi đua khen thưởng › Nhập quyết định › chọn “Từ Excel” (`/awards/new?mode=import`); (4) nghỉ có phép nếu cần — Nghỉ có phép › Nhập từ Excel. Mỗi trang có file mẫu, xem trước lỗi theo dòng và file lỗi để sửa rồi nhập lại; nhập lại cùng file không tạo trùng. HR đối soát số lượng với file gốc (trang Đoàn thể, Báo cáo) | HR |
| Thí điểm 1 tháng | 1–2 bộ phận; Quy tắc › Ngày bắt đầu tính đi trễ = ngày bắt đầu thí điểm; chạy song song cách làm cũ; ghi baseline thời gian chốt công + xếp loại | HR + bộ phận thí điểm |
| Toàn đơn vị | Gửi mail kích hoạt theo đợt **tối đa 300 người/đợt** (mỗi đợt một file nhập có chọn “Gửi mail kích hoạt ngay”, hoặc Quản trị › Tài khoản › Gửi lại kích hoạt); hàng đợi gửi 30 mail/phút → 300 mail ≈ 10 phút | HR + CNTT |
| Hướng dẫn | Menu avatar › Hướng dẫn sử dụng (`/help`): 1 trang cho mỗi vai trò, số liệu (hạn giải trình, ngưỡng cảnh báo, hạn xếp loại) tự theo Quy tắc đang áp dụng | HR |

Checklist Phase 12 (MANUAL, ghi kết quả tại đây):
- [ ] `https://<tên miền nội bộ>` mở được với chứng chỉ hợp lệ
- [ ] `/api/health` OK; worker sống sau khi khởi động lại máy chủ
- [ ] Mail thật tới hộp thư công ty (không vào spam)
- [ ] Bản sao lưu đêm đầu tồn tại và khôi phục thử thành công trên staging
- [ ] Vòng lặp tháng thí điểm hoàn tất, đo được thời gian chốt tháng
- [ ] Runbook được CNTT đọc và xác nhận
