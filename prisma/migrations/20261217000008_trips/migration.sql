-- Migration 8: trips
CREATE TABLE countries (code char(2) PRIMARY KEY, name_vi text NOT NULL, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE passports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id   uuid NOT NULL REFERENCES employees(id),
  number_enc    bytea NOT NULL,
  number_last4  char(4) NOT NULL,
  type          passport_type NOT NULL,
  issued_on     date NOT NULL,
  expires_on    date NOT NULL CHECK (expires_on > issued_on),
  held_by_org   boolean NOT NULL DEFAULT false,
  is_current    boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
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
  created_by         text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX overseas_trips_dates ON overseas_trips (depart_on, return_on) WHERE status <> 'CANCELLED';
CREATE TABLE trip_countries (
  trip_id      uuid NOT NULL REFERENCES overseas_trips(id) ON DELETE CASCADE,
  country_code char(2) NOT NULL REFERENCES countries(code),
  created_at timestamptz NOT NULL DEFAULT now(),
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
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trip_id, employee_id)
);
CREATE UNIQUE INDEX trip_one_leader ON trip_members (trip_id) WHERE is_leader;
