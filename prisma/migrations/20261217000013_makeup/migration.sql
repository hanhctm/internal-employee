-- Migration 13: makeup
CREATE TABLE makeup_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id           uuid NOT NULL REFERENCES employees(id),
  approver_employee_id  uuid NOT NULL REFERENCES employees(id),
  status                makeup_status NOT NULL DEFAULT 'PENDING',
  required_minutes      int NOT NULL CHECK (required_minutes > 0),
  planned_minutes       int NOT NULL,
  work_description      text NOT NULL,
  plan_file_id          uuid NOT NULL REFERENCES files(id),
  decision_note         text,
  decided_by            text REFERENCES users(id),
  decided_at            timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (planned_minutes >= required_minutes),
  CHECK (status NOT IN ('REJECTED','NEEDS_INFO','FAILED') OR coalesce(btrim(decision_note), '') <> '')
);
CREATE TABLE makeup_targets (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  makeup_request_id  uuid NOT NULL REFERENCES makeup_requests(id) ON DELETE CASCADE,
  late_incident_id   uuid REFERENCES late_incidents(id),
  target_date        date NOT NULL,
  minutes            int NOT NULL CHECK (minutes > 0),
  kind               text NOT NULL CHECK (kind IN ('LATE','EARLY_LEAVE','ABSENT')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX makeup_targets_one_active_per_incident ON makeup_targets (late_incident_id) WHERE late_incident_id IS NOT NULL;
CREATE TABLE makeup_sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  makeup_request_id  uuid NOT NULL REFERENCES makeup_requests(id) ON DELETE CASCADE,
  employee_id        uuid NOT NULL REFERENCES employees(id),
  work_date          date NOT NULL,
  start_at           timestamptz NOT NULL,
  end_at             timestamptz NOT NULL CHECK (end_at > start_at),
  planned_minutes    int GENERATED ALWAYS AS ((extract(epoch FROM end_at - start_at) / 60)::int) STORED,
  actual_minutes     int,
  reconciled_at      timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT makeup_sessions_no_overlap EXCLUDE USING gist (employee_id WITH =, tstzrange(start_at, end_at) WITH &&)
);
