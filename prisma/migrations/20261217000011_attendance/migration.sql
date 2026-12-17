-- Migration 11: attendance
CREATE TABLE attendance_mappings (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name    text NOT NULL UNIQUE,
  config  jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE attendance_imports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id      uuid REFERENCES files(id),
  mapping_id   uuid REFERENCES attendance_mappings(id),
  source       text NOT NULL DEFAULT 'FILE' CHECK (source IN ('FILE','API')),
  date_from    date,
  date_to      date,
  status       import_status NOT NULL DEFAULT 'QUEUED',
  stats        jsonb,
  error        text,
  created_by   text NOT NULL REFERENCES users(id),
  finished_at  timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE attendance_punches (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id  uuid NOT NULL REFERENCES employees(id),
  punched_at   timestamptz NOT NULL,
  import_id    uuid NOT NULL REFERENCES attendance_imports(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, punched_at)
);
CREATE TABLE attendance_days (
  employee_id    uuid NOT NULL REFERENCES employees(id),
  work_date      date NOT NULL,
  day_type       day_type NOT NULL,
  shift_id       uuid REFERENCES shifts(id),
  first_in       timestamptz,
  last_out       timestamptz,
  minutes_late   int NOT NULL DEFAULT 0,
  minutes_early  int NOT NULL DEFAULT 0,
  is_absent      boolean NOT NULL DEFAULT false,
  computed_at    timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, work_date)
);
