-- Migration 10: schedule
CREATE TABLE shifts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL,
  start_time     time NOT NULL,
  end_time       time NOT NULL,
  break_start    time,
  break_end      time,
  weekdays       smallint[] NOT NULL,
  grace_minutes  smallint NOT NULL DEFAULT 5 CHECK (grace_minutes BETWEEN 0 AND 60),
  is_active      boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE TABLE shift_assignments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id       uuid NOT NULL REFERENCES shifts(id),
  org_unit_id    uuid REFERENCES org_units(id),
  employee_id    uuid REFERENCES employees(id),
  effective_from date NOT NULL,
  effective_to   date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((org_unit_id IS NULL) <> (employee_id IS NULL))
);
CREATE TABLE holidays (
  date  date PRIMARY KEY,
  name  text NOT NULL,
  kind  holiday_kind NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE leaves (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id  uuid NOT NULL REFERENCES employees(id),
  from_date    date NOT NULL,
  to_date      date NOT NULL CHECK (to_date >= from_date),
  part         day_part NOT NULL DEFAULT 'FULL',
  leave_type   text NOT NULL,
  note         text,
  created_by   text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (part = 'FULL' OR from_date = to_date)
);
CREATE INDEX leaves_employee_range ON leaves USING gist (employee_id, daterange(from_date, to_date, '[]'));
