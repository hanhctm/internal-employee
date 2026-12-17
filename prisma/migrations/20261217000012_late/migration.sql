-- Migration 12: late
CREATE TABLE late_reasons (
  code                  text PRIMARY KEY,
  name                  text NOT NULL,
  requires_actual_time  boolean NOT NULL DEFAULT false,
  sort_order            int NOT NULL DEFAULT 0,
  is_active             boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE late_incidents (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id           uuid NOT NULL REFERENCES employees(id),
  work_date             date NOT NULL,
  shift_start_at        timestamptz NOT NULL,
  first_in_at           timestamptz NOT NULL,
  minutes_late          int NOT NULL CHECK (minutes_late > 0),
  status                late_status NOT NULL DEFAULT 'PENDING',
  status_before_makeup  late_status,
  explanation_due_at    timestamptz NOT NULL,
  reminder_sent_at      timestamptz,
  paused_remaining      interval,
  approver_employee_id  uuid NOT NULL REFERENCES employees(id),
  counts_toward_threshold boolean GENERATED ALWAYS AS (status IN ('REJECTED','EXPIRED')) STORED,
  import_id             uuid REFERENCES attendance_imports(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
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
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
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
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, month, level)
);
