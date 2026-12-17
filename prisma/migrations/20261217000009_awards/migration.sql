-- Migration 9: awards
CREATE TABLE award_types (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                     text NOT NULL UNIQUE,
  name                     text NOT NULL,
  cycle                    award_cycle NOT NULL,
  target                   award_target NOT NULL DEFAULT 'INDIVIDUAL',
  requires_award_type_id   uuid REFERENCES award_types(id),
  eligibility_rule         jsonb,
  sort_order               int NOT NULL DEFAULT 0,
  is_active                boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE awards (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id      uuid NOT NULL REFERENCES employees(id),
  award_type_id    uuid NOT NULL REFERENCES award_types(id),
  period_year      smallint NOT NULL,
  period_half      smallint CHECK (period_half IN (1, 2)),
  decision_no      text NOT NULL,
  decision_date    date NOT NULL,
  award_level      text,
  amount           numeric(14,0),
  decision_file_id uuid REFERENCES files(id),
  note             text,
  created_by       text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX awards_once_per_period ON awards (employee_id, award_type_id, period_year, coalesce(period_half, 0));
