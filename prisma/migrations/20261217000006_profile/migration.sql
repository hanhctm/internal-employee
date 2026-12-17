-- Migration 6: profile
CREATE TABLE employee_identity (
  employee_id             uuid PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
  cccd_enc                bytea NOT NULL,
  cccd_hash               bytea NOT NULL UNIQUE,
  cccd_last4              char(4) NOT NULL,
  cccd_issue_date         date NOT NULL,
  cccd_issue_place        text NOT NULL,
  cccd_expiry_date        date,
  cccd_front_file_id      uuid REFERENCES files(id),
  cccd_back_file_id       uuid REFERENCES files(id),
  permanent_address_line  text NOT NULL,
  permanent_ward          text NOT NULL,
  permanent_province      text NOT NULL,
  current_address_line    text,
  current_ward            text,
  current_province        text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE dependents (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id          uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  full_name            text NOT NULL,
  relation             text NOT NULL,
  dob                  date NOT NULL,
  gender               gender,
  id_number_enc        bytea,
  id_number_last4      char(4),
  health_insurance_no  text,
  insurance_scheme     text,
  insured_from         date,
  insured_to           date,
  is_insured           boolean NOT NULL DEFAULT false,
  deleted_at           timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dependents_employee_idx ON dependents (employee_id) WHERE deleted_at IS NULL;
CREATE TABLE profile_change_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id       uuid NOT NULL REFERENCES employees(id),
  change_group      change_group NOT NULL,
  target_id         uuid,
  payload_enc       bytea NOT NULL,
  evidence_file_ids uuid[] NOT NULL DEFAULT '{}',
  status            request_status NOT NULL DEFAULT 'PENDING',
  reviewed_by       text REFERENCES users(id),
  reviewed_at       timestamptz,
  review_note       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'REJECTED' OR review_note IS NOT NULL)
);
CREATE UNIQUE INDEX pcr_one_pending ON profile_change_requests (employee_id, change_group, coalesce(target_id, '00000000-0000-0000-0000-000000000000'))
  WHERE status = 'PENDING';
