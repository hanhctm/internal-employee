-- Migration 7: unions
CREATE TABLE union_organizations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,
  name                text NOT NULL,
  is_party            boolean NOT NULL DEFAULT false,
  gender_restriction  gender,
  max_age_years       smallint,
  sort_order          int NOT NULL DEFAULT 0,
  is_active           boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE memberships (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id      uuid NOT NULL REFERENCES employees(id),
  organization_id  uuid NOT NULL REFERENCES union_organizations(id),
  joined_on        date NOT NULL,
  cell_name        text,
  position_title   text,
  status           membership_status NOT NULL DEFAULT 'ACTIVE',
  ended_on         date,
  note             text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'ACTIVE') = (ended_on IS NULL))
);
CREATE UNIQUE INDEX memberships_one_active ON memberships (employee_id, organization_id) WHERE status = 'ACTIVE';
CREATE TABLE party_member_details (
  membership_id  uuid PRIMARY KEY REFERENCES memberships(id) ON DELETE CASCADE,
  admitted_on    date NOT NULL,
  official_on    date,
  card_no_enc    bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (official_on IS NULL OR official_on >= admitted_on)
);
CREATE TABLE user_permissions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission      app_permission NOT NULL,
  organization_id uuid REFERENCES union_organizations(id),
  granted_by      text NOT NULL REFERENCES users(id),
  reason          text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((permission = 'UNION_OFFICER') = (organization_id IS NOT NULL))
);
CREATE UNIQUE INDEX user_permissions_uq ON user_permissions (user_id, permission, coalesce(organization_id, '00000000-0000-0000-0000-000000000000'));
