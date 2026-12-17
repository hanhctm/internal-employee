# Internal Employee (IE)

Phần mềm quản lý nhân sự nội bộ: hồ sơ, đoàn thể, công tác nước ngoài, thi đua khen thưởng,
xếp loại A/B/C hằng tháng, chấm công & giải trình đi trễ, công bù, báo cáo và quản trị.

Bộ tài liệu thiết kế (nguồn sự thật) nằm trong `docs/spec/`:
PRD · Tech Stack · App Flow · Backend Schema · Design System · Implementation Plan.

## Chạy môi trường dev

Yêu cầu: Node.js 24 LTS, Docker + Compose v2.

```bash
cp .env.example .env            # điền DATA_ENCRYPTION_KEY, DATA_HASH_PEPPER, BETTER_AUTH_SECRET
docker compose -f docker-compose.dev.yml up -d   # PostgreSQL 17 + Mailpit (http://localhost:8025)
npm ci
npx prisma migrate deploy && npx prisma generate
npm run db:seed:test            # dữ liệu mẫu: 3 đơn vị, 30 nhân viên, 1 tháng chấm công
npm run dev                     # http://localhost:3000
npm run worker                  # tiến trình job nền (mail, nhập chấm công, cron)
```

Tài khoản mẫu sau `db:seed:test` (mật khẩu `Matkhau123`): xem `prisma/seed.ts`
(admin@donvi.vn, hr@donvi.vn, leader@donvi.vn, manager@donvi.vn, nv01@donvi.vn …).

## Kiểm thử

```bash
npm test             # Vitest — quy tắc nghiệp vụ trong src/server/rules
npm run test:e2e     # Playwright — cần CSDL test đã seed + Mailpit
```

## Triển khai

Xem `docs/runbook.md` (Docker Compose + Nginx trên máy chủ nội bộ).
