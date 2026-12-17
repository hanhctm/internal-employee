-- Migration 4: org_employees
CREATE TABLE org_units (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL UNIQUE,
  name                text NOT NULL,
  parent_id           uuid REFERENCES org_units(id),
  manager_employee_id uuid,
  path                text NOT NULL DEFAULT '',
  sort_order          int NOT NULL DEFAULT 0,
  is_active           boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX org_units_path_idx ON org_units (path text_pattern_ops);

CREATE TABLE employees (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                    text NOT NULL UNIQUE,
  attendance_code         text UNIQUE,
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
  social_insurance_no     text,
  health_facility         text,
  avatar_file_id          uuid REFERENCES files(id),
  profile_reviewed_at     timestamptz,
  welcome_skips           smallint NOT NULL DEFAULT 0,
  search_text             text GENERATED ALWAYS AS (
                            lower(immutable_unaccent(full_name || ' ' || code || ' ' || phone))) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'LEFT') = (left_on IS NOT NULL))
);
CREATE INDEX employees_search_trgm ON employees USING gin (search_text gin_trgm_ops);
CREATE INDEX employees_org_unit_idx ON employees (org_unit_id) WHERE status = 'ACTIVE';

ALTER TABLE org_units ADD CONSTRAINT org_units_manager_fk FOREIGN KEY (manager_employee_id) REFERENCES employees(id);
ALTER TABLE files ADD CONSTRAINT files_owner_fk FOREIGN KEY (owner_employee_id) REFERENCES employees(id);

CREATE FUNCTION org_units_set_path() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_path text;
BEGIN
  IF NEW.parent_id IS NULL THEN
    NEW.path := '/' || NEW.id || '/';
  ELSE
    IF NEW.parent_id = NEW.id THEN
      RAISE EXCEPTION 'Đơn vị cha không hợp lệ (tạo vòng lặp)';
    END IF;
    SELECT path INTO parent_path FROM org_units WHERE id = NEW.parent_id;
    IF parent_path LIKE '%/' || NEW.id || '/%' THEN
      RAISE EXCEPTION 'Đơn vị cha không hợp lệ (tạo vòng lặp)';
    END IF;
    NEW.path := parent_path || NEW.id || '/';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER org_units_set_path BEFORE INSERT OR UPDATE OF parent_id ON org_units
  FOR EACH ROW EXECUTE FUNCTION org_units_set_path();

-- Sau khi đổi path, cập nhật path của toàn bộ cây con trong cùng giao dịch
CREATE FUNCTION org_units_cascade_path() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.path IS DISTINCT FROM OLD.path THEN
    UPDATE org_units SET path = NEW.path || substring(path FROM length(OLD.path) + 1)
     WHERE path LIKE OLD.path || '%' AND id <> NEW.id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER org_units_cascade_path AFTER UPDATE OF parent_id ON org_units
  FOR EACH ROW EXECUTE FUNCTION org_units_cascade_path();
