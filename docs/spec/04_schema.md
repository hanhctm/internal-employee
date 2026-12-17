# Internal Employee — Backend Schema
| Internal Employee (IE) |
| Backend Schema Document |
| Mọi bảng, quan hệ, chính sách truy cập, thuật toán, trigger và API. Tài liệu xây dựng PostgreSQL + Prisma cho Claude Code. |
| Version 1.0 | Tháng 12/2026 | Audience: Claude Code |

| Quyết định | Lựa chọn |
| Tenancy | Một đơn vị, một CSDL. Không có cột org_id. |
| Nguồn sự thật | DDL SQL trong tài liệu này. schema.prisma viết tương đương (model PascalCase, @@map/@map về snake_case). Phần Prisma không diễn tả được (partial unique, CHECK, trigger, generated column) viết trong migration SQL. |
| Khóa chính | uuid sinh bằng gen_random_uuid(); riêng audit_logs dùng bigint identity. |
| Thời gian | Thời điểm: timestamptz. Ngày làm việc, ngày sinh, ngày cấp: date. Tháng: date = ngày 1 của tháng. |
| Phân quyền | Ở tầng ứng dụng (service nhận actor). Không dùng PostgreSQL RLS vì chỉ một ứng dụng truy cập CSDL qua một tài khoản. |
| Dữ liệu nhạy cảm | Số CCCD, số định danh thân nhân, số hộ chiếu, số thẻ Đảng: cột *_enc bytea (AES-256-GCM) + *_last4 để hiển thị che + *_hash bytea (HMAC-SHA256) khi cần kiểm tra trùng. Thông tin Đảng viên tách bảng riêng. |
| Xóa | Không xóa vật lý dữ liệu nghiệp vụ. Nhân viên nghỉ việc: status = LEFT. Danh mục: is_active = false. Thân nhân: deleted_at. |
| Lượt đi trễ | Tối đa 1 lượt / nhân viên / ngày (unique). Trạng thái theo sơ đồ ở App Flow 5.1 + CANCELLED (nghỉ có phép nhập sau). |
| Idempotent | Unique constraint là cơ chế chống trùng: punch (nhân viên, thời điểm), lượt trễ (nhân viên, ngày), cảnh báo (nhân viên, tháng, mức), mail (dedupe_key). |
| Quy tắc nghiệp vụ | Bảng rule_sets có phiên bản + ngày hiệu lực; mọi phép tính dùng bản có hiệu lực tại ngày được tính. |
| Nhật ký kiểm toán | audit_logs chỉ INSERT; trigger chặn UPDATE/DELETE. |
| Tìm kiếm | unaccent + pg_trgm trên cột search_text của employees. |
| Xếp loại | 1 bản ghi / nhân viên / kỳ; lưu cả gợi ý và kết quả; kỳ CLOSED thì trigger chặn sửa. |

## 1. Tổng quan schema
IE dùng 45 bảng trong schema public (+ schema pgboss do pg-boss tự quản lý). Extension bắt buộc: pgcrypto (gen_random_uuid), unaccent, pg_trgm, btree_gist (chống trùng khoảng thời gian).
| Nhóm | Bảng | Số dòng ước tính | Mục đích |
| Tài khoản | users, sessions, accounts, verifications | 1 / người dùng | Bảng của better-auth; users.employee_id nối sang hồ sơ |
| Tài khoản | user_roles, user_permissions | vài dòng / người | Vai trò và quyền bổ sung |
| Tổ chức | org_units | 20–200 | Cây phòng/ban/đội |
| M1 Hồ sơ | employees, employee_identity, dependents, profile_change_requests | ~2.000 / ~2.000 / ~5.000 / vài trăm mỗi năm | Hồ sơ, giấy tờ, thân nhân, yêu cầu thay đổi |
| M2 Đoàn thể | union_organizations, memberships, party_member_details | 4+ / ~4.000 / vài trăm | Tổ chức, tư cách thành viên, chi tiết Đảng viên |
| M3 Công tác | countries, passports, overseas_trips, trip_countries, trip_members | 250 / ~500 / vài chục mỗi năm | Hộ chiếu, chuyến đi, người đi |
| M4 Khen thưởng | award_types, awards | 4+ / vài nghìn mỗi năm | Danh mục danh hiệu, thành tích |
| M5 Xếp loại | rating_periods, rating_submissions, monthly_ratings | 12 / năm; ~24.000 / năm | Kỳ, nộp theo bộ phận, kết quả từng người |
| M6 Chấm công | shifts, shift_assignments, holidays, leaves, attendance_mappings, attendance_imports, attendance_punches, attendance_days | punches ~1 triệu / năm; days ~500.000 / năm | Ca, lịch, nghỉ phép, dữ liệu chấm công |
| M6 Đi trễ | late_reasons, late_incidents, late_explanations, late_warnings | ~20.000 lượt / năm | Lượt trễ, giải trình, cảnh báo |
| M7 Công bù | makeup_requests, makeup_targets, makeup_sessions | vài nghìn / năm | Đăng ký, phần cần bù, buổi làm bù |
| Hệ thống | files, notifications, email_templates, email_outbox, rule_sets, audit_logs | — | File, thông báo, mail, cấu hình, nhật ký |

### 1.1 Enum
```
CREATE TYPE app_role          AS ENUM ('EMPLOYEE','MANAGER','HR','LEADER','ADMIN');
CREATE TYPE app_permission    AS ENUM ('PII_VIEW','PARTY_VIEW','UNION_OFFICER');
CREATE TYPE gender            AS ENUM ('MALE','FEMALE');
CREATE TYPE employee_status   AS ENUM ('ACTIVE','LEFT');
CREATE TYPE change_group      AS ENUM ('IDENTITY','PERMANENT_ADDRESS','DEPENDENT_ADD','DEPENDENT_UPDATE','DEPENDENT_REMOVE');
CREATE TYPE request_status    AS ENUM ('PENDING','APPROVED','REJECTED','CANCELLED');
CREATE TYPE membership_status AS ENUM ('ACTIVE','TRANSFERRED','GRADUATED','ENDED');
CREATE TYPE passport_type     AS ENUM ('ORDINARY','OFFICIAL','DIPLOMATIC');
CREATE TYPE trip_status       AS ENUM ('PLANNED','ONGOING','RETURNED','REPORTED','CANCELLED');
CREATE TYPE award_cycle       AS ENUM ('YEAR','HALF_YEAR','ADHOC');
CREATE TYPE award_target      AS ENUM ('INDIVIDUAL','FAMILY');
CREATE TYPE period_status     AS ENUM ('OPEN','CLOSED');
CREATE TYPE grade             AS ENUM ('A','B','C');
CREATE TYPE holiday_kind      AS ENUM ('HOLIDAY','COMPENSATORY_OFF','COMPENSATORY_WORKDAY');
CREATE TYPE day_part          AS ENUM ('FULL','AM','PM');
CREATE TYPE import_status     AS ENUM ('QUEUED','PROCESSING','DONE','FAILED');
CREATE TYPE day_type          AS ENUM ('WORKDAY','WEEKEND','HOLIDAY','LEAVE','HALF_LEAVE','TRIP','MAKEUP');
CREATE TYPE late_status       AS ENUM ('PENDING','SUBMITTED','ACCEPTED','REJECTED','EXPIRED','MAKEUP_PENDING','MADE_UP','CANCELLED');
CREATE TYPE decision          AS ENUM ('ACCEPTED','REJECTED');
CREATE TYPE makeup_status     AS ENUM ('PENDING','NEEDS_INFO','APPROVED','REJECTED','COMPLETED','SHORTFALL','FAILED','CANCELLED');
CREATE TYPE outbox_status     AS ENUM ('PENDING','SENT','FAILED');
```
| Enum | Nhãn tiếng Việt (trong src/lib/constants.ts) |
| late_status | PENDING Chờ giải trình · SUBMITTED Chờ duyệt · ACCEPTED Được chấp nhận · REJECTED Không chấp nhận · EXPIRED Không giải trình · MAKEUP_PENDING Chờ làm bù · MADE_UP Đã bù · CANCELLED Đã hủy (nghỉ có phép) |
| makeup_status | PENDING Chờ duyệt · NEEDS_INFO Cần bổ sung · APPROVED Đã duyệt · REJECTED Từ chối · COMPLETED Đã bù · SHORTFALL Bù thiếu · FAILED Không đạt · CANCELLED Đã hủy |
| trip_status | PLANNED Dự kiến · ONGOING Đang công tác · RETURNED Đã về · REPORTED Đã báo cáo · CANCELLED Đã hủy |
| membership_status | ACTIVE Đang sinh hoạt · TRANSFERRED Chuyển sinh hoạt · GRADUATED Đã trưởng thành · ENDED Ra khỏi tổ chức |

## 2. Định nghĩa bảng
Mọi bảng có created_at timestamptz NOT NULL DEFAULT now(); bảng có sửa có thêm updated_at (trigger 6.1). Hai cột này không lặp lại trong DDL dưới đây. FK mặc định ON DELETE RESTRICT trừ khi ghi khác.
### 2.1 Tài khoản và phân quyền
| 2.1.1 users / sessions / accounts / verifications |
| Sinh bằng npx @better-auth/cli generate rồi đổi tên bảng sang số nhiều snake_case. Thêm các cột tùy chỉnh dưới đây vào users (khai báo qua user.additionalFields). |

```
-- cột thêm vào users (ngoài id, email, name, email_verified, image của better-auth)
ALTER TABLE users ADD COLUMN employee_id uuid UNIQUE REFERENCES employees(id);
ALTER TABLE users ADD COLUMN is_active boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN must_change_password boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN failed_login_count int NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until timestamptz;
ALTER TABLE users ADD COLUMN last_login_at timestamptz;
```
```
CREATE TABLE user_roles (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role    app_role NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE TABLE user_permissions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission      app_permission NOT NULL,
  organization_id uuid REFERENCES union_organizations(id), -- chỉ dùng với UNION_OFFICER
  granted_by      text NOT NULL REFERENCES users(id),
  reason          text NOT NULL,
  CHECK ((permission = 'UNION_OFFICER') = (organization_id IS NOT NULL))
);
CREATE UNIQUE INDEX user_permissions_uq ON user_permissions (user_id, permission, coalesce(organization_id, '00000000-0000-0000-0000-000000000000'));
```
### 2.2 Tổ chức
```
CREATE TABLE org_units (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,
  name                text NOT NULL,
  parent_id           uuid REFERENCES org_units(id),
  manager_employee_id uuid REFERENCES employees(id),   -- quản lý trực tiếp của đơn vị
  path                text NOT NULL,                   -- materialized path '/root/p1/p2/', cập nhật bằng trigger 6.2
  sort_order          int NOT NULL DEFAULT 0,
  is_active           boolean NOT NULL DEFAULT true
);
CREATE INDEX org_units_path_idx ON org_units (path text_pattern_ops);
```
### 2.3 M1 — Hồ sơ
```
CREATE TABLE employees (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                    text NOT NULL UNIQUE,              -- mã nhân viên
  attendance_code         text UNIQUE,                       -- mã trên máy chấm công
  full_name               text NOT NULL,
  dob                     date NOT NULL,
  gender                  gender NOT NULL,
  org_unit_id             uuid NOT NULL REFERENCES org_units(id),
  position                text NOT NULL,
  phone                   text NOT NULL CHECK (phone ~ '^0[0-9]{9}$'),
  phone_secondary         text,
  email_work              text NOT NULL UNIQUE,
  email_personal          text,
  emergency_contact_name  text,
  emergency_contact_phone text,
  hire_date               date NOT NULL,
  status                  employee_status NOT NULL DEFAULT 'ACTIVE',
  left_on                 date,
  social_insurance_no     text,                              -- mã số BHXH
  health_facility         text,                              -- nơi KCB ban đầu
  avatar_file_id          uuid REFERENCES files(id),
  profile_reviewed_at     timestamptz,
  welcome_skips           smallint NOT NULL DEFAULT 0,
  search_text             text GENERATED ALWAYS AS (
                            lower(immutable_unaccent(full_name || ' ' || code || ' ' || phone))) STORED,
  CHECK ((status = 'LEFT') = (left_on IS NOT NULL))
);
CREATE INDEX employees_search_trgm ON employees USING gin (search_text gin_trgm_ops);
CREATE INDEX employees_org_unit_idx ON employees (org_unit_id) WHERE status = 'ACTIVE';

CREATE TABLE employee_identity (
  employee_id             uuid PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
  cccd_enc                bytea NOT NULL,
  cccd_hash               bytea NOT NULL UNIQUE,             -- HMAC để chống trùng
  cccd_last4              char(4) NOT NULL,
  cccd_issue_date         date NOT NULL,
  cccd_issue_place        text NOT NULL,
  cccd_expiry_date        date,
  cccd_front_file_id      uuid REFERENCES files(id),
  cccd_back_file_id       uuid REFERENCES files(id),
  permanent_address_line  text NOT NULL,
  permanent_ward          text NOT NULL,                     -- phường/xã (đơn vị hành chính 2 cấp)
  permanent_province      text NOT NULL,
  current_address_line    text,
  current_ward            text,
  current_province        text
);

CREATE TABLE dependents (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id          uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  full_name            text NOT NULL,
  relation             text NOT NULL,      -- từ danh mục: Vợ, Chồng, Con, Cha, Mẹ, Cha vợ/chồng, Mẹ vợ/chồng
  dob                  date NOT NULL,
  gender               gender,
  id_number_enc        bytea,
  id_number_last4      char(4),
  health_insurance_no  text,               -- mã BHYT
  insurance_scheme     text,               -- hình thức tham gia
  insured_from         date,
  insured_to           date,
  is_insured           boolean NOT NULL DEFAULT false,
  deleted_at           timestamptz
);
CREATE INDEX dependents_employee_idx ON dependents (employee_id) WHERE deleted_at IS NULL;

CREATE TABLE profile_change_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id       uuid NOT NULL REFERENCES employees(id),
  change_group      change_group NOT NULL,
  target_id         uuid,                          -- dependents.id khi sửa/xóa thân nhân
  payload_enc       bytea NOT NULL,                -- JSON giá trị mới, mã hóa (có thể chứa CCCD)
  evidence_file_ids uuid[] NOT NULL DEFAULT '{}',
  status            request_status NOT NULL DEFAULT 'PENDING',
  reviewed_by       text REFERENCES users(id),
  reviewed_at       timestamptz,
  review_note       text,
  CHECK (status <> 'REJECTED' OR review_note IS NOT NULL)
);
CREATE UNIQUE INDEX pcr_one_pending ON profile_change_requests (employee_id, change_group, coalesce(target_id, '00000000-0000-0000-0000-000000000000'))
  WHERE status = 'PENDING';
```
immutable_unaccent(text) là hàm wrapper IMMUTABLE quanh unaccent('unaccent', $1) (bắt buộc để dùng trong generated column), tạo trong migration đầu tiên.
### 2.4 M2 — Đoàn thể
```
CREATE TABLE union_organizations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,      -- DOAN, HOIPN, DANG, CONGDOAN
  name                text NOT NULL,
  is_party            boolean NOT NULL DEFAULT false,  -- true với DANG: cần PARTY_VIEW
  gender_restriction  gender,                    -- FEMALE với HOIPN
  max_age_years       smallint,                  -- 30 với DOAN (chỉ nhắc, không chặn)
  sort_order          int NOT NULL DEFAULT 0,
  is_active           boolean NOT NULL DEFAULT true
);

CREATE TABLE memberships (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id      uuid NOT NULL REFERENCES employees(id),
  organization_id  uuid NOT NULL REFERENCES union_organizations(id),
  joined_on        date NOT NULL,
  cell_name        text,                         -- chi đoàn / chi bộ / tổ công đoàn
  position_title   text,                         -- Bí thư, Ủy viên, Tổ trưởng…
  status           membership_status NOT NULL DEFAULT 'ACTIVE',
  ended_on         date,
  note             text,
  CHECK ((status = 'ACTIVE') = (ended_on IS NULL))
);
CREATE UNIQUE INDEX memberships_one_active ON memberships (employee_id, organization_id) WHERE status = 'ACTIVE';

CREATE TABLE party_member_details (
  membership_id  uuid PRIMARY KEY REFERENCES memberships(id) ON DELETE CASCADE,
  admitted_on    date NOT NULL,                  -- ngày vào Đảng
  official_on    date,                           -- ngày chính thức
  card_no_enc    bytea,
  CHECK (official_on IS NULL OR official_on >= admitted_on)
);
```
### 2.5 M3 — Công tác nước ngoài
```
CREATE TABLE countries (code char(2) PRIMARY KEY, name_vi text NOT NULL, is_active boolean NOT NULL DEFAULT true);

CREATE TABLE passports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id   uuid NOT NULL REFERENCES employees(id),
  number_enc    bytea NOT NULL,
  number_last4  char(4) NOT NULL,
  type          passport_type NOT NULL,
  issued_on     date NOT NULL,
  expires_on    date NOT NULL CHECK (expires_on > issued_on),
  held_by_org   boolean NOT NULL DEFAULT false,  -- đơn vị giữ hộ chiếu công vụ
  is_current    boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX passports_one_current ON passports (employee_id, type) WHERE is_current;

CREATE TABLE overseas_trips (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_no        text NOT NULL,
  decision_date      date NOT NULL,
  decision_file_id   uuid REFERENCES files(id),
  purpose            text NOT NULL,
  host_organization  text,
  cities             text,
  depart_on          date NOT NULL,
  return_on          date NOT NULL CHECK (return_on >= depart_on),
  actual_return_on   date,
  funding_source     text,
  estimated_cost     numeric(14,0),
  status             trip_status NOT NULL DEFAULT 'PLANNED',
  cancelled_reason   text,
  created_by         text NOT NULL REFERENCES users(id)
);
CREATE INDEX overseas_trips_dates ON overseas_trips (depart_on, return_on) WHERE status <> 'CANCELLED';

CREATE TABLE trip_countries (
  trip_id      uuid NOT NULL REFERENCES overseas_trips(id) ON DELETE CASCADE,
  country_code char(2) NOT NULL REFERENCES countries(code),
  PRIMARY KEY (trip_id, country_code)
);

CREATE TABLE trip_members (
  trip_id              uuid NOT NULL REFERENCES overseas_trips(id) ON DELETE CASCADE,
  employee_id          uuid NOT NULL REFERENCES employees(id),
  is_leader            boolean NOT NULL DEFAULT false,
  passport_id          uuid REFERENCES passports(id),
  report_file_id       uuid REFERENCES files(id),
  report_summary       text CHECK (char_length(report_summary) <= 1000),
  report_submitted_at  timestamptz,
  PRIMARY KEY (trip_id, employee_id)
);
CREATE UNIQUE INDEX trip_one_leader ON trip_members (trip_id) WHERE is_leader;
```
### 2.6 M4 — Thi đua khen thưởng
```
CREATE TABLE award_types (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                     text NOT NULL UNIQUE,  -- CSTD, LDTT, GD_TANCANG, KT_6T
  name                     text NOT NULL,
  cycle                    award_cycle NOT NULL,
  target                   award_target NOT NULL DEFAULT 'INDIVIDUAL',
  requires_award_type_id   uuid REFERENCES award_types(id),  -- CSTD cần LDTT cùng năm
  eligibility_rule         jsonb,                 -- xem 6.6; NULL = không gợi ý tự động
  sort_order               int NOT NULL DEFAULT 0,
  is_active                boolean NOT NULL DEFAULT true
);

CREATE TABLE awards (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id      uuid NOT NULL REFERENCES employees(id),
  award_type_id    uuid NOT NULL REFERENCES award_types(id),
  period_year      smallint NOT NULL,
  period_half      smallint CHECK (period_half IN (1, 2)),  -- 1 = 6 tháng đầu năm; NULL với danh hiệu năm
  decision_no      text NOT NULL,
  decision_date    date NOT NULL,
  award_level      text,                 -- cấp khen
  amount           numeric(14,0),        -- VND
  decision_file_id uuid REFERENCES files(id),
  note             text,
  created_by       text NOT NULL REFERENCES users(id)
);
CREATE UNIQUE INDEX awards_once_per_period ON awards (employee_id, award_type_id, period_year, coalesce(period_half, 0));
```
Seed bắt buộc: 4 tổ chức đoàn thể (DOAN max_age 30, HOIPN gender FEMALE, DANG is_party, CONGDOAN); 4 danh hiệu (LDTT YEAR, CSTD YEAR requires LDTT, GD_TANCANG YEAR target FAMILY eligibility_rule NULL, KT_6T HALF_YEAR).
### 2.7 M5 — Xếp loại tháng
```
CREATE TABLE rating_periods (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month       date NOT NULL UNIQUE CHECK (extract(day FROM month) = 1),
  status      period_status NOT NULL DEFAULT 'OPEN',
  due_on      date NOT NULL,                 -- ngày 5 tháng sau (theo rule_sets)
  opened_at   timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz,
  closed_by   text REFERENCES users(id),
  close_note  text,                          -- bắt buộc khi chốt dù còn thiếu
  CHECK ((status = 'CLOSED') = (closed_at IS NOT NULL))
);

CREATE TABLE rating_submissions (            -- việc nộp theo từng người xếp loại
  period_id          uuid NOT NULL REFERENCES rating_periods(id),
  rater_employee_id  uuid NOT NULL REFERENCES employees(id),
  submitted_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, rater_employee_id)
);

CREATE TABLE monthly_ratings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id           uuid NOT NULL REFERENCES rating_periods(id),
  employee_id         uuid NOT NULL REFERENCES employees(id),
  org_unit_id         uuid NOT NULL REFERENCES org_units(id),  -- chụp lại đơn vị tại thời điểm mở kỳ
  rater_employee_id   uuid NOT NULL REFERENCES employees(id),  -- quản lý trực tiếp tại thời điểm mở kỳ
  suggested_grade     grade NOT NULL,
  suggestion_reasons  jsonb NOT NULL,        -- {"lateCounted":3,"absentDays":0,"warningLevel":1,"rule":"LATE_GE_3_MAX_B"}
  grade               grade,
  comment             text,
  rated_by            text REFERENCES users(id),
  rated_at            timestamptz,
  UNIQUE (period_id, employee_id),
  CHECK (grade IS NULL OR (grade <> 'C' AND grade = suggested_grade) OR coalesce(btrim(comment), '') <> '')
);
CREATE INDEX monthly_ratings_rater ON monthly_ratings (period_id, rater_employee_id);
```
### 2.8 M6 — Ca, lịch, nghỉ phép
```
CREATE TABLE shifts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL,
  start_time     time NOT NULL,             -- 07:30
  end_time       time NOT NULL,             -- 16:30
  break_start    time,
  break_end      time,
  weekdays       smallint[] NOT NULL,       -- ISO 1=Thứ 2 … 7=Chủ nhật; mặc định {1,2,3,4,5}
  grace_minutes  smallint NOT NULL DEFAULT 5 CHECK (grace_minutes BETWEEN 0 AND 60),
  is_active      boolean NOT NULL DEFAULT true,
  CHECK (end_time > start_time)
);

CREATE TABLE shift_assignments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id       uuid NOT NULL REFERENCES shifts(id),
  org_unit_id    uuid REFERENCES org_units(id),
  employee_id    uuid REFERENCES employees(id),
  effective_from date NOT NULL,
  effective_to   date,
  CHECK ((org_unit_id IS NULL) <> (employee_id IS NULL))
);
-- Ưu tiên: gán cá nhân > gán đơn vị gần nhất theo cây > ca mặc định (rule_sets.defaultShiftId)

CREATE TABLE holidays (
  date  date PRIMARY KEY,
  name  text NOT NULL,
  kind  holiday_kind NOT NULL   -- COMPENSATORY_WORKDAY = ngày cuối tuần phải đi làm bù nghỉ lễ
);

CREATE TABLE leaves (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id  uuid NOT NULL REFERENCES employees(id),
  from_date    date NOT NULL,
  to_date      date NOT NULL CHECK (to_date >= from_date),
  part         day_part NOT NULL DEFAULT 'FULL',   -- AM/PM chỉ khi from_date = to_date
  leave_type   text NOT NULL,                      -- Phép năm, Ốm đau, Việc riêng có lương…
  note         text,
  created_by   text NOT NULL REFERENCES users(id),
  CHECK (part = 'FULL' OR from_date = to_date)
);
CREATE INDEX leaves_employee_range ON leaves USING gist (employee_id, daterange(from_date, to_date, '[]'));
```
### 2.9 M6 — Dữ liệu chấm công
```
CREATE TABLE attendance_mappings (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name    text NOT NULL UNIQUE,
  config  jsonb NOT NULL   -- {"sheet":1,"headerRow":1,"codeCol":"A","dateCol":"B","timeCol":"C","dateFormat":"dd/MM/yyyy","combined":false}
);

CREATE TABLE attendance_imports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id      uuid REFERENCES files(id),
  mapping_id   uuid REFERENCES attendance_mappings(id),
  source       text NOT NULL DEFAULT 'FILE' CHECK (source IN ('FILE','API')),
  date_from    date,
  date_to      date,
  status       import_status NOT NULL DEFAULT 'QUEUED',
  stats        jsonb,          -- {"rows":44000,"inserted":43800,"duplicates":200,"unmatchedCodes":["0123"],"newLateIncidents":312,"emailsQueued":312,"makeupReconciled":4}
  error        text,
  created_by   text NOT NULL REFERENCES users(id),
  finished_at  timestamptz
);

CREATE TABLE attendance_punches (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id  uuid NOT NULL REFERENCES employees(id),
  punched_at   timestamptz NOT NULL,
  import_id    uuid NOT NULL REFERENCES attendance_imports(id),
  UNIQUE (employee_id, punched_at)
);

CREATE TABLE attendance_days (            -- tính lại từ punches + lịch, ghi đè khi nhập lại
  employee_id    uuid NOT NULL REFERENCES employees(id),
  work_date      date NOT NULL,
  day_type       day_type NOT NULL,
  shift_id       uuid REFERENCES shifts(id),
  first_in       timestamptz,
  last_out       timestamptz,
  minutes_late   int NOT NULL DEFAULT 0,
  minutes_early  int NOT NULL DEFAULT 0,
  is_absent      boolean NOT NULL DEFAULT false,   -- ngày làm việc, không punch, không nghỉ phép
  computed_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, work_date)
);
```
### 2.10 M6 — Đi trễ
```
CREATE TABLE late_reasons (
  code                  text PRIMARY KEY,   -- SICK, FAMILY, TRAFFIC, ASSIGNED_OUTSIDE, FORGOT_PUNCH, OTHER
  name                  text NOT NULL,
  requires_actual_time  boolean NOT NULL DEFAULT false,   -- true với FORGOT_PUNCH
  sort_order            int NOT NULL DEFAULT 0,
  is_active             boolean NOT NULL DEFAULT true
);

CREATE TABLE late_incidents (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id           uuid NOT NULL REFERENCES employees(id),
  work_date             date NOT NULL,
  shift_start_at        timestamptz NOT NULL,
  first_in_at           timestamptz NOT NULL,
  minutes_late          int NOT NULL CHECK (minutes_late > 0),
  status                late_status NOT NULL DEFAULT 'PENDING',
  status_before_makeup  late_status,                    -- để quay lại khi công bù thất bại
  explanation_due_at    timestamptz NOT NULL,
  reminder_sent_at      timestamptz,
  paused_remaining      interval,                       -- thời gian còn lại khi chuyển MAKEUP_PENDING
  approver_employee_id  uuid NOT NULL REFERENCES employees(id),  -- quản lý trực tiếp tại ngày đó
  counts_toward_threshold boolean GENERATED ALWAYS AS (status IN ('REJECTED','EXPIRED')) STORED,
  import_id             uuid REFERENCES attendance_imports(id),
  UNIQUE (employee_id, work_date)
);
CREATE INDEX late_incidents_month ON late_incidents (employee_id, work_date) WHERE counts_toward_threshold;
CREATE INDEX late_incidents_due ON late_incidents (explanation_due_at) WHERE status = 'PENDING';
CREATE INDEX late_incidents_approver ON late_incidents (approver_employee_id) WHERE status = 'SUBMITTED';

CREATE TABLE late_explanations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  late_incident_id  uuid NOT NULL UNIQUE REFERENCES late_incidents(id),
  reason_code       text NOT NULL REFERENCES late_reasons(code),
  content           text NOT NULL CHECK (char_length(btrim(content)) >= 10),
  actual_in_time    time,
  evidence_file_id  uuid REFERENCES files(id),
  submitted_at      timestamptz NOT NULL DEFAULT now(),
  decision          decision,
  decision_note     text,
  decided_by        text REFERENCES users(id),
  decided_at        timestamptz,
  CHECK (decision IS DISTINCT FROM 'REJECTED' OR coalesce(btrim(decision_note), '') <> '')
);

CREATE TABLE late_warnings (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id        uuid NOT NULL REFERENCES employees(id),
  month              date NOT NULL CHECK (extract(day FROM month) = 1),
  level              smallint NOT NULL CHECK (level IN (1, 2, 3)),
  counted_incidents  int NOT NULL,
  total_minutes      int NOT NULL,
  sent_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, month, level)
);
```
### 2.11 M7 — Công bù
```
CREATE TABLE makeup_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id           uuid NOT NULL REFERENCES employees(id),
  approver_employee_id  uuid NOT NULL REFERENCES employees(id),
  status                makeup_status NOT NULL DEFAULT 'PENDING',
  required_minutes      int NOT NULL CHECK (required_minutes > 0),
  planned_minutes       int NOT NULL,
  work_description      text NOT NULL,
  plan_file_id          uuid NOT NULL REFERENCES files(id),    -- kế hoạch đính kèm: bắt buộc
  decision_note         text,
  decided_by            text REFERENCES users(id),
  decided_at            timestamptz,
  CHECK (planned_minutes >= required_minutes),
  CHECK (status NOT IN ('REJECTED','NEEDS_INFO','FAILED') OR coalesce(btrim(decision_note), '') <> '')
);

CREATE TABLE makeup_targets (               -- phần cần bù
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  makeup_request_id  uuid NOT NULL REFERENCES makeup_requests(id) ON DELETE CASCADE,
  late_incident_id   uuid REFERENCES late_incidents(id),
  target_date        date NOT NULL,
  minutes            int NOT NULL CHECK (minutes > 0),
  kind               text NOT NULL CHECK (kind IN ('LATE','EARLY_LEAVE','ABSENT'))
);
CREATE UNIQUE INDEX makeup_targets_one_active_per_incident ON makeup_targets (late_incident_id) WHERE late_incident_id IS NOT NULL;
-- khi request bị REJECTED/FAILED/CANCELLED, service xóa makeup_targets của nó để giải phóng lượt trễ

CREATE TABLE makeup_sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  makeup_request_id  uuid NOT NULL REFERENCES makeup_requests(id) ON DELETE CASCADE,
  employee_id        uuid NOT NULL REFERENCES employees(id),   -- lặp lại để dùng exclusion constraint
  work_date          date NOT NULL,
  start_at           timestamptz NOT NULL,
  end_at             timestamptz NOT NULL CHECK (end_at > start_at),
  planned_minutes    int GENERATED ALWAYS AS ((extract(epoch FROM end_at - start_at) / 60)::int) STORED,
  actual_minutes     int,
  reconciled_at      timestamptz,
  EXCLUDE USING gist (employee_id WITH =, tstzrange(start_at, end_at) WITH &&)
);
```
### 2.12 Hệ thống
```
CREATE TABLE files (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key        text NOT NULL UNIQUE,        -- {category}/{yyyy}/{mm}/{uuid}.{ext}
  original_name      text NOT NULL,
  mime_type          text NOT NULL,
  size_bytes         int NOT NULL CHECK (size_bytes <= 12582912),
  sha256             char(64) NOT NULL,
  is_encrypted       boolean NOT NULL DEFAULT false,
  is_sensitive       boolean NOT NULL DEFAULT false,  -- ảnh CCCD: ghi audit khi tải
  category           text NOT NULL,               -- avatar, cccd, evidence, makeup-plan, decision, trip-report, import
  owner_employee_id  uuid REFERENCES employees(id),
  uploaded_by        text NOT NULL REFERENCES users(id)
);

CREATE TABLE notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        text NOT NULL,
  title       text NOT NULL,
  body        text,
  link        text,
  read_at     timestamptz
);
CREATE INDEX notifications_unread ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;

CREATE TABLE email_templates (
  code        text PRIMARY KEY,     -- trùng tên file mẫu, vd. 'late-explanation-request'
  subject     text NOT NULL,
  intro       text NOT NULL,        -- đoạn nội dung chính, có biến {{...}}
  updated_by  text REFERENCES users(id)
);

CREATE TABLE email_outbox (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key     text NOT NULL UNIQUE,
  template_code  text NOT NULL REFERENCES email_templates(code),
  to_addresses   text[] NOT NULL,
  cc_addresses   text[] NOT NULL DEFAULT '{}',
  data           jsonb NOT NULL,
  status         outbox_status NOT NULL DEFAULT 'PENDING',
  attempts       smallint NOT NULL DEFAULT 0,
  last_error     text,
  sent_at        timestamptz
);
CREATE INDEX email_outbox_pending ON email_outbox (created_at) WHERE status = 'PENDING';

CREATE TABLE rule_sets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  effective_from  date NOT NULL UNIQUE,
  config          jsonb NOT NULL,       -- cấu trúc ở mục 6.3
  created_by      text NOT NULL REFERENCES users(id)
);

CREATE TABLE audit_logs (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT now(),
  actor_user_id text REFERENCES users(id),
  action       text NOT NULL,          -- vd. employee.update, pii.view, rating.close, rules.update
  entity_type  text NOT NULL,
  entity_id    text,
  ip           inet,
  before       jsonb,
  after        jsonb
);
CREATE INDEX audit_logs_entity ON audit_logs (entity_type, entity_id, at DESC);
CREATE INDEX audit_logs_actor ON audit_logs (actor_user_id, at DESC);
```
## 3. Quan hệ thực thể
| Quan hệ | Bội số | Cột FK | Khi xóa cha |
| users → employees | 1:1 (tùy chọn) | users.employee_id | RESTRICT |
| employees → org_units | N:1 | employees.org_unit_id | RESTRICT |
| org_units → org_units (cha) | N:1 | org_units.parent_id | RESTRICT |
| org_units → employees (quản lý) | N:1 | org_units.manager_employee_id | RESTRICT |
| employee_identity → employees | 1:1 | employee_identity.employee_id | CASCADE |
| dependents → employees | N:1 | dependents.employee_id | CASCADE |
| memberships → employees / union_organizations | N:1 / N:1 | memberships.employee_id / organization_id | RESTRICT |
| party_member_details → memberships | 1:1 | party_member_details.membership_id | CASCADE |
| passports → employees | N:1 | passports.employee_id | RESTRICT |
| trip_members → overseas_trips / employees | N:1 / N:1 | trip_members.trip_id / employee_id | CASCADE / RESTRICT |
| awards → employees / award_types | N:1 / N:1 | awards.employee_id / award_type_id | RESTRICT |
| monthly_ratings → rating_periods / employees | N:1 / N:1 | monthly_ratings.period_id / employee_id | RESTRICT |
| attendance_punches → attendance_imports | N:1 | attendance_punches.import_id | RESTRICT |
| late_incidents → employees | N:1 | late_incidents.employee_id | RESTRICT |
| late_explanations → late_incidents | 1:1 | late_explanations.late_incident_id | RESTRICT |
| makeup_targets → makeup_requests | N:1 | makeup_targets.makeup_request_id | CASCADE |
| makeup_targets → late_incidents | 1:1 khi đang hiệu lực | makeup_targets.late_incident_id | RESTRICT |
| makeup_sessions → makeup_requests | N:1 | makeup_sessions.makeup_request_id | CASCADE |
| notifications → users | N:1 | notifications.user_id | CASCADE |

## 4. Xác thực và phân quyền
### 4.1 Kiến trúc
better-auth quản lý phiên bằng cookie HttpOnly. Mọi Server Component, Server Action và Route Handler gọi getActor() (trong src/server/auth.ts) để nhận đối tượng Actor; không có phiên → redirect /login (trang) hoặc 401 (API).
| Quy tắc bắt buộc |
| Không tin vai trò hay phạm vi gửi lên từ client. Actor luôn được dựng lại từ CSDL theo phiên (cache theo request bằng React.cache). Mọi hàm service nhận actor làm tham số đầu tiên và tự áp điều kiện lọc — thiếu bước này là lỗi bảo mật. |

### 4.2 Cấu trúc Actor
```
type Actor = {
  userId: string
  employeeId: string | null
  roles: Set<'EMPLOYEE' | 'MANAGER' | 'HR' | 'LEADER' | 'ADMIN'>
  permissions: Set<'PII_VIEW' | 'PARTY_VIEW'>
  unionOfficerOf: string[]          // union_organizations.id
  managedUnitPaths: string[]        // path của các org_units mà employeeId là manager_employee_id
}
```
- MANAGER không lưu tay: người là manager_employee_id của ít nhất 1 đơn vị được tự cộng vai trò này khi dựng Actor. user_roles chỉ lưu HR, LEADER, ADMIN (EMPLOYEE ngầm định khi có employee_id).
- Phạm vi quản lý = mọi nhân viên có org_units.path LIKE managedPath || '%', trừ chính mình.
### 4.3 Quản lý trực tiếp của một nhân viên
Hàm resolveApprover(employeeId): lấy đơn vị của nhân viên → nếu manager_employee_id khác chính họ thì đó là người duyệt; nếu nhân viên chính là quản lý đơn vị (hoặc đơn vị chưa có quản lý) thì đi ngược lên đơn vị cha. Đến gốc mà không có → người có vai trò LEADER đầu tiên theo rule_sets.config.topApproverEmployeeId. Kết quả được chụp lại vào late_incidents.approver_employee_id, makeup_requests.approver_employee_id, monthly_ratings.rater_employee_id lúc tạo, để đổi quản lý giữa chừng không làm mất việc đang chờ. HR có thao tác “Chuyển người duyệt” cho việc đang chờ.
## 5. Chính sách truy cập dữ liệu
Thay cho RLS của mẫu, mỗi service áp các chính sách dưới đây. “Phạm vi” = nhân viên trong managedUnitPaths. Mỗi dòng phải có test tích hợp chứng minh truy cập ngoài phạm vi trả 403.
| Dữ liệu | EMPLOYEE | MANAGER | HR | LEADER | ADMIN |
| employees (cơ bản, liên lạc) | Đọc/sửa liên lạc của mình | Đọc trong phạm vi | Đọc/ghi tất cả | Đọc tất cả | Đọc tên, mã, đơn vị, email (để gán tài khoản) |
| employee_identity, dependents | Đọc của mình (số đã che; xem đầy đủ của mình có audit); sửa qua yêu cầu | — | Đọc (che); đầy đủ khi có PII_VIEW + audit; ghi | — | — |
| profile_change_requests | Tạo/hủy của mình | — | Đọc/duyệt | — | — |
| memberships (trừ Đảng) | Đọc của mình | Đọc trong phạm vi | Đọc/ghi | Đọc | — |
| memberships Đảng + party_member_details | Đọc của mình | — | Chỉ khi PARTY_VIEW (đọc/ghi) | Chỉ khi PARTY_VIEW (đọc) | — |
| memberships theo tổ chức (UNION_OFFICER) | — | — | — | — | — (cán bộ phụ trách: đọc thành viên tổ chức mình; tổ chức is_party cần thêm PARTY_VIEW) |
| passports, overseas_trips, trip_members | Đọc chuyến của mình, nộp báo cáo của mình | — | Đọc/ghi | Đọc | — |
| awards | Đọc của mình | Đọc trong phạm vi | Đọc/ghi | Đọc | — |
| monthly_ratings | Đọc của mình khi kỳ CLOSED | Đọc/ghi dòng có rater = mình khi kỳ OPEN; đọc phạm vi | Đọc tất cả; chốt/mở kỳ | Như MANAGER với cấp dưới trực tiếp; đọc tất cả | — |
| attendance_days, late_incidents | Đọc của mình | Đọc trong phạm vi | Đọc tất cả | Đọc tất cả | — |
| late_explanations | Tạo/sửa của mình khi PENDING/SUBMITTED chưa quyết | Quyết khi approver = mình | Đọc; chuyển người duyệt | Đọc | — |
| makeup_* | Tạo/sửa/hủy của mình khi PENDING/NEEDS_INFO | Quyết khi approver = mình | Đọc; chuyển người duyệt | Đọc | — |
| attendance_imports, leaves, holidays | — | — | Đọc/ghi | — | holidays: đọc/ghi |
| shifts, rule_sets, catalogs, email_templates, org_units | — | — | Đọc | — | Đọc/ghi |
| users, user_roles, user_permissions | — | — | Tạo tài khoản EMPLOYEE | — | Đọc/ghi |
| audit_logs | — | — | Đọc sự kiện nghiệp vụ | — | Đọc tất cả |
| files | Theo quyền của bản ghi sở hữu file | ← | ← | ← | ← |

Một người có nhiều vai trò được hợp quyền. Không ai được duyệt giải trình, công bù, thay đổi hồ sơ hay xếp loại cho chính mình, kể cả HR.
## 6. Thuật toán, hàm và trigger
Logic nghiệp vụ nằm trong src/server/rules/* dưới dạng hàm thuần (input → output, không truy cập CSDL) để unit test. CSDL chỉ giữ các bất biến không được phép sai (trigger 6.1, 6.2, 6.9, 6.10).
### 6.1 updated_at tự động
```
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
-- gắn BEFORE UPDATE cho mọi bảng có cột updated_at
```
### 6.2 Đường dẫn cây đơn vị
```
CREATE FUNCTION org_units_set_path() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN NEW.path := '/' || NEW.id || '/';
  ELSE
    SELECT path || NEW.id || '/' INTO NEW.path FROM org_units WHERE id = NEW.parent_id;
    IF NEW.path LIKE '%/' || NEW.id || '/%/' || NEW.id || '/%' OR
       (SELECT path FROM org_units WHERE id = NEW.parent_id) LIKE '%/' || NEW.id || '/%' THEN
      RAISE EXCEPTION 'Đơn vị cha không hợp lệ (tạo vòng lặp)';
    END IF;
  END IF;
  RETURN NEW;
END $$;
-- BEFORE INSERT OR UPDATE OF parent_id; sau khi đổi path, cập nhật lại path của toàn bộ cây con trong cùng giao dịch
```
### 6.3 Cấu hình quy tắc (rule_sets.config)
```
{
  "defaultShiftId": "uuid",
  "lateTrackingStartDate": "2027-02-01",
  "explanationDeadlineWorkingDays": 2,
  "explanationReminderAfterWorkingDays": 1,
  "warningLevels": [
    { "level": 1, "minCounted": 3 },
    { "level": 2, "minCounted": 5, "orMinTotalMinutes": 120 },
    { "level": 3, "consecutiveMonthsAtLevel2": 2 }
  ],
  "rating": {
    "dueDayOfMonth": 5,
    "reminderDays": [3, 5],
    "maxShareA": 0.3,
    "rules": [
      { "code": "ABSENT_OR_LATE_GE_5_C", "ifAbsentDaysGte": 1, "orLateCountedGte": 5, "maxGrade": "C" },
      { "code": "LATE_GE_3_MAX_B", "ifLateCountedGte": 3, "maxGrade": "B" }
    ],
    "default": "A"
  },
  "makeup": { "withinDays": 30, "maxFileMb": 10 },
  "trips": { "reportDueDays": 15, "passportMinValidityMonths": 6 },
  "identity": { "cccdExpiryWarnDays": 60 },
  "email": { "ratePerMinute": 30 },
  "topApproverEmployeeId": "uuid"
}
```
Giá trị trên là mặc định giả định (PRD 12.2), seed vào rule_sets đầu tiên. Zod schema ruleSetSchema validate khi ADMIN lưu. getRules(date) trả bản có effective_from lớn nhất ≤ date.
### 6.4 Tính ngày công và phát hiện đi trễ
Chạy trong job process-attendance-import cho mỗi cặp (nhân viên, ngày) có punch mới, trong một giao dịch mỗi 500 nhân viên.
- shift = resolveShift(employee, date) (ưu tiên theo 2.8).
- dayType: có trong holidays HOLIDAY/COMPENSATORY_OFF → HOLIDAY; COMPENSATORY_WORKDAY → WORKDAY; thứ không thuộc shift.weekdays → WEEKEND; có leave FULL → LEAVE; leave AM/PM → HALF_LEAVE; người nằm trong trip_members của chuyến không hủy bao ngày đó → TRIP; ngày có makeup_session đã duyệt và không phải ngày làm việc → MAKEUP; còn lại WORKDAY.
- firstIn = punch sớm nhất trong cửa sổ [start − 4h, end]; lastOut = punch muộn nhất trong [start, end + 6h]. Punch thuộc khung makeup_session không tính vào firstIn/lastOut của ca thường.
- Giờ vào để tính: WORKDAY → shift.start_time; HALF_LEAVE AM → break_end (nếu ca có nghỉ trưa, ngược lại bỏ qua); HALF_LEAVE PM → start_time; loại khác → không tính trễ.
- So sánh ở độ chính xác phút: inMin = truncateToMinute(firstIn), start = dateAt(startTime, 'Asia/Ho_Chi_Minh'). Nếu inMin > start + grace thì minutesLate = (inMin − start) / 60s, ngược lại 0. Số phút trễ tính từ giờ vào ca, không trừ ân hạn: vào 07:38 với ca 07:30 + 5 phút ân hạn → trễ 8 phút.
- WORKDAY không có punch nào → is_absent = true (không tạo lượt trễ; dùng cho gợi ý xếp loại và báo cáo).
- Upsert attendance_days. Nếu minutesLate > 0 và date >= lateTrackingStartDate → INSERT … ON CONFLICT (employee_id, work_date) DO NOTHING vào late_incidents với explanation_due_at = addWorkingDays(now, 2) và approver_employee_id = resolveApprover(); nếu insert thành công → enqueueEmail('late-explanation-request', dedupeKey 'late-request:'+id) + notification.
- Nếu ngày đã có lượt trễ mà tính lại ra minutesLate = 0 (vd. HR nhập bổ sung punch sớm hơn) và lượt đó đang PENDING → chuyển CANCELLED. Trạng thái khác giữ nguyên, ghi cảnh báo vào stats của lô để HR xem xét.
| Trường hợp biên bắt buộc có unit test |
| Đúng giờ ân hạn (07:35:00 không trễ, 07:35:59 không trễ, 07:36:00 trễ 6 phút) · nghỉ lễ · ngày làm bù nghỉ lễ rơi vào Thứ 7 · nghỉ phép buổi sáng về làm chiều · đang công tác · punch lúc 23:50 ngày trước · nhập lại cùng file · đổi ca giữa tháng (shift_assignments.effective_from) · punch rơi vào buổi làm bù. |

### 6.5 Cộng ngày làm việc
addWorkingDays(from: Date, n: number, employeeId): đi từng ngày theo lịch Asia/Ho_Chi_Minh, bỏ qua ngày không thuộc ca của nhân viên và ngày HOLIDAY/COMPENSATORY_OFF, tính COMPENSATORY_WORKDAY là ngày làm việc. Kết quả = cùng giờ-phút của from vào ngày làm việc thứ n. Ví dụ: mail gửi 10:15 Thứ 6 → hạn 10:15 Thứ 3 tuần sau.
### 6.6 Đánh giá ngưỡng cảnh báo
evaluateWarnings(employeeId, month) chạy sau mỗi lần một lượt trễ của tháng đổi trạng thái:
- counted = số late_incidents của tháng có counts_toward_threshold; totalMinutes = tổng minutes_late của các lượt đó.
- Với mỗi mức trong warningLevels theo thứ tự tăng dần: nếu đạt điều kiện → INSERT INTO late_warnings … ON CONFLICT DO NOTHING; nếu insert thành công → mail late-warning (dedupeKey warning:{emp}:{yyyy-mm}:L{n}), người nhận theo PRD 5.7.3.
- Mức 3: đạt khi tháng này và tháng trước đều có bản ghi mức 2.
- Không xóa cảnh báo đã gửi khi counted giảm (PRD FR-6.12).
### 6.7 Gợi ý xếp loại
suggestGrade({lateCounted, absentDays, warningLevel}, rules): duyệt rating.rules theo thứ tự, lấy maxGrade thấp nhất trong các quy tắc thỏa mãn; không quy tắc nào thỏa → rating.default. Trả {grade, reasons:[codes]} để lưu suggestion_reasons và hiển thị tooltip “Vì sao gợi ý B: 3 lượt trễ không được chấp nhận”. Job open-rating-period tạo rating_periods + 1 monthly_ratings cho mỗi nhân viên ACTIVE có hire_date ≤ ngày cuối tháng; người xếp loại = resolveApprover(). Khi lượt trễ tháng đó đổi trạng thái trong lúc kỳ còn OPEN, tính lại suggested_grade (không đổi grade đã chọn).
### 6.8 Đối chiếu buổi làm bù
reconcileMakeup(session) chạy khi có punch của ngày làm bù (và bởi daily-alerts cho buổi đã qua 2 ngày mà chưa có dữ liệu):
- in = punch sớm nhất trong [start_at − 30 phút, end_at]; out = punch muộn nhất trong [start_at, end_at + 2h].
- actual = minutes(min(out, end_at) − max(in, start_at)), thiếu in hoặc out → 0.
- Khi mọi session của request đã reconcile: tổng actual ≥ required_minutes → request COMPLETED, mọi late_incident trong makeup_targets → MADE_UP; ngược lại → SHORTFALL (quản lý quyết: COMPLETED hoặc FAILED).
- FAILED / REJECTED / CANCELLED → xóa makeup_targets, mỗi lượt trễ về status_before_makeup; nếu giá trị đó là PENDING và explanation_due_at đã qua → EXPIRED. Sau đó gọi evaluateWarnings.
- Khi lượt trễ chuyển sang MAKEUP_PENDING, đồng hồ hạn giải trình dừng: lưu explanation_due_at − now() vào paused_remaining; khi quay về PENDING đặt explanation_due_at = now() + paused_remaining.
### 6.9 Khóa kỳ xếp loại đã chốt
```
CREATE FUNCTION monthly_ratings_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT status FROM rating_periods WHERE id = coalesce(NEW.period_id, OLD.period_id)) = 'CLOSED'
     AND current_setting('app.allow_closed_period_edit', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Kỳ xếp loại đã chốt';
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER monthly_ratings_lock BEFORE INSERT OR UPDATE OR DELETE ON monthly_ratings
  FOR EACH ROW EXECUTE FUNCTION monthly_ratings_lock();
-- thao tác "Mở lại kỳ" đổi status về OPEN trước, không cần biến app.allow_closed_period_edit
```
### 6.10 Nhật ký chỉ ghi thêm
```
CREATE FUNCTION audit_logs_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'audit_logs chỉ cho phép INSERT'; END $$;
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
```
### 6.11 Gợi ý thi đua (award_types.eligibility_rule)
```
{ "window": "HALF_YEAR_1", "requireAllMonthsRated": true, "maxCountC": 0, "minCountA": 6 }
{ "window": "YEAR", "requireAllMonthsRated": true, "maxCountC": 0 }
```
checkEligibility(employee, awardType, year): đếm grade trong cửa sổ từ monthly_ratings của kỳ CLOSED; kiểm tra requires_award_type_id đã có trong awards cùng năm. Trả {eligible, reasons[]}. eligibility_rule = NULL → không tính, giao diện báo “Chưa cấu hình tiêu chí”. Nhân viên vào làm giữa kỳ → requireAllMonthsRated khiến họ không đủ điều kiện (HR vẫn nhập tay được).
## 7. Tìm kiếm
```
-- q đã qua lower(immutable_unaccent(q)) ở tầng ứng dụng
SELECT id, code, full_name, org_unit_id
FROM employees e
WHERE e.status = 'ACTIVE'
  AND e.search_text LIKE '%' || $q || '%'
  AND ( $isAll OR EXISTS (SELECT 1 FROM org_units u WHERE u.id = e.org_unit_id AND u.path LIKE ANY ($managedPaths)) )
ORDER BY similarity(e.search_text, $q) DESC, e.full_name
LIMIT 8;
```
Index GIN trigram khiến LIKE '%…%' chạy nhanh với vài nghìn dòng. Không tìm theo CCCD.
## 8. API và Server Actions
Ghi dữ liệu dùng Server Actions (src/server/actions/*); Route Handlers chỉ dùng cho: xác thực, tải/xuất file, poll trạng thái, dữ liệu client cần làm mới. Mọi action/route: getActor() → validate Zod → gọi service → ghi audit (nếu là ghi) → trả kết quả.
### 8.1 Route Handlers
| Method | Route | Quyền | Mục đích |
| GET/POST | /api/auth/[...all] | Công khai | Handler của better-auth (đăng nhập, đăng xuất, đặt lại mật khẩu, SSO) |
| POST | /api/auth/activate | Token | Kích hoạt tài khoản, đặt mật khẩu lần đầu |
| GET | /api/files/[id] | Theo bản ghi sở hữu | Tải file; audit nếu is_sensitive |
| POST | /api/files | Đã đăng nhập | Upload (multipart), trả file_id; kiểm tra magic bytes + giới hạn theo category |
| GET | /api/imports/attendance/[id]/status | HR | Poll trạng thái lô nhập |
| GET | /api/employees/search?q= | MGR, HR, LDR | Ô tìm nhân viên (mục 7) |
| GET | /api/notifications?unread=1 | ALL | Chuông thông báo |
| GET | /api/exports/[report]?… | HR, LDR (+ MGR với báo cáo đơn vị) | Xuất Excel; report ∈ employees, unions, trips, awards, ratings, attendance, late, makeup; audit |
| GET | /api/templates/[name].xlsx | HR | File mẫu nhập liệu |
| GET | /api/health | Công khai (nội bộ) | Kiểm tra CSDL + worker heartbeat cho giám sát |

### 8.2 Server Actions theo module
| Module | Action | Quyền | Ghi chú |
| M1 | updateMyContact, requestProfileChange, cancelProfileChange | EMPLOYEE (chính mình) | requestProfileChange mã hóa payload |
| M1 | revealMyCccd, revealEmployeeCccd | Chính mình / HR + PII_VIEW | Trả số đầy đủ, ghi audit pii.view |
| M1 | createEmployee, updateEmployee, upsertIdentity, upsertDependent, removeDependent, markEmployeeLeft | HR | markEmployeeLeft khóa tài khoản |
| M1 | reviewProfileChange(id, APPROVE|REJECT, note) | HR | Áp payload trong giao dịch |
| M1 | importEmployees(fileId, mode) | HR | Trả báo cáo dòng lỗi |
| M1 | markProfileReviewed, skipWelcome | ALL |  |
| M2 | addMembership, endMembership, updateMembership, upsertPartyDetails, bulkAddMembers | HR (Đảng: + PARTY_VIEW) | Kiểm tra giới tính cho HOIPN |
| M3 | upsertPassport, createTrip, updateTrip, cancelTrip, setActualReturn, addTripMember, removeTripMember | HR | Trả cảnh báo hộ chiếu/trùng lịch |
| M3 | submitTripReport | Người đi | Chuyến → REPORTED khi mọi người đã nộp |
| M4 | createAwardDecision(type, period, decision, employeeIds[]), updateAward, deleteAward | HR | Báo trùng theo unique index |
| M4 | getEligibility(type, year) | HR | Đọc |
| M5 | setRating(id, grade, comment), applySuggestions(periodId), submitRatings(periodId) | MANAGER/LEADER (rater) |  |
| M5 | remindRaters(periodId), closePeriod(periodId, note?), reopenPeriod(periodId, reason), reassignRater | HR |  |
| M6 | createAttendanceImport(fileId, mappingId) | HR | Tạo bản ghi + đẩy job |
| M6 | saveMapping, assignAttendanceCode | HR |  |
| M6 | createLeave, deleteLeave, importLeaves | HR | Leave trùng ngày có lượt trễ → CANCELLED |
| M6 | submitExplanation(lateId, input), updateExplanation | Chủ lượt trễ | Chỉ khi PENDING hoặc SUBMITTED chưa quyết và chưa quá hạn |
| M6 | decideExplanation(lateId, decision, note), bulkAcceptExplanations(ids[]) | Approver | Kiểm tra trạng thái trong UPDATE … WHERE status='SUBMITTED' để chống duyệt trùng |
| M6 | reassignApprover(entity, id, employeeId) | HR |  |
| M7 | createMakeupRequest, updateMakeupRequest, cancelMakeupRequest | Chủ đăng ký | Kiểm tra 30 ngày, trùng ca, tổng phút |
| M7 | decideMakeup(id, APPROVE|NEEDS_INFO|REJECT, note), confirmShortfall(id, COMPLETED|FAILED, note) | Approver |  |
| M8 | (đọc qua Server Components + /api/exports) |  |  |
| M9 | upsertOrgUnit, moveOrgUnit, upsertShift, assignShift, upsertHoliday, saveRuleSet, upsertCatalogItem, updateEmailTemplate, sendTestEmail, retryEmail | ADMIN (holidays: + HR) |  |
| M9 | createUser, setRoles, grantPermission(reason), revokePermission, resendActivation, lockUser | ADMIN (HR: createUser EMPLOYEE) |  |
| Chung | markNotificationRead, markAllNotificationsRead, changePassword, revokeOtherSessions | ALL |  |

## 9. Lưu trữ file
Thay cho storage bucket của mẫu: một thư mục FILE_STORAGE_DIR, phân theo category. Không có URL công khai; mọi lượt tải qua /api/files/[id].
| Category | Đường dẫn | Mã hóa | Quyền tải |
| avatar | avatar/yyyy/mm/uuid.jpg | Không | Mọi người đã đăng nhập |
| cccd | cccd/yyyy/mm/uuid.bin | AES-256-GCM | Chủ hồ sơ; HR + PII_VIEW (audit) |
| evidence | evidence/yyyy/mm/uuid.ext | Không | Chủ + người duyệt + HR |
| makeup-plan | makeup-plan/yyyy/mm/uuid.ext | Không | Chủ + người duyệt + HR |
| decision | decision/yyyy/mm/uuid.pdf | Không | HR, LEADER; người có tên trong quyết định |
| trip-report | trip-report/yyyy/mm/uuid.ext | Không | Người đi, HR, LEADER |
| import | import/yyyy/mm/uuid.ext | Không | HR; xóa sau 30 ngày (job purge) |

## 10. Thứ tự migration
Tên thư mục do Prisma sinh (yyyymmddhhmmss_<name>); thứ tự và nội dung phải như sau.
| # | Tên | Nội dung |
| 1 | extensions | pgcrypto, unaccent, pg_trgm, btree_gist; hàm immutable_unaccent; hàm set_updated_at |
| 2 | enums | Mọi enum mục 1.1 |
| 3 | files | Bảng files (users chưa có → FK uploaded_by thêm ở bước 5) |
| 4 | org_employees | org_units (chưa FK manager), employees, FK manager, trigger path |
| 5 | auth | users (+ cột tùy chỉnh), sessions, accounts, verifications, user_roles; FK files.uploaded_by |
| 6 | profile | employee_identity, dependents, profile_change_requests |
| 7 | unions | union_organizations, memberships, party_member_details, user_permissions |
| 8 | trips | countries, passports, overseas_trips, trip_countries, trip_members |
| 9 | awards | award_types, awards |
| 10 | schedule | shifts, shift_assignments, holidays, leaves |
| 11 | attendance | attendance_mappings, attendance_imports, attendance_punches, attendance_days |
| 12 | late | late_reasons, late_incidents, late_explanations, late_warnings |
| 13 | makeup | makeup_requests, makeup_targets, makeup_sessions |
| 14 | ratings | rating_periods, rating_submissions, monthly_ratings, trigger khóa kỳ |
| 15 | system | notifications, email_templates, email_outbox, rule_sets, audit_logs + trigger append-only |
| 16 | updated_at_triggers | Gắn set_updated_at cho mọi bảng có updated_at |

Seed (prisma/seed.ts): 4 tổ chức đoàn thể, 4 danh hiệu, 6 lý do trễ, danh mục quốc gia, ca mặc định 07:30–16:30, rule_sets mặc định, 15 mẫu email, 1 tài khoản ADMIN từ biến môi trường. Seed test (--test): cây 3 đơn vị, 30 nhân viên đủ vai trò, 1 tháng dữ liệu chấm công mẫu.
— Hết tài liệu —