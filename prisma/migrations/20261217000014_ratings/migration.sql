-- Migration 14: ratings
CREATE TABLE rating_periods (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month       date NOT NULL UNIQUE CHECK (extract(day FROM month) = 1),
  status      period_status NOT NULL DEFAULT 'OPEN',
  due_on      date NOT NULL,
  opened_at   timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz,
  closed_by   text REFERENCES users(id),
  close_note  text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'CLOSED') = (closed_at IS NOT NULL))
);
CREATE TABLE rating_submissions (
  period_id          uuid NOT NULL REFERENCES rating_periods(id),
  rater_employee_id  uuid NOT NULL REFERENCES employees(id),
  submitted_at       timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, rater_employee_id)
);
CREATE TABLE monthly_ratings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id           uuid NOT NULL REFERENCES rating_periods(id),
  employee_id         uuid NOT NULL REFERENCES employees(id),
  org_unit_id         uuid NOT NULL REFERENCES org_units(id),
  rater_employee_id   uuid NOT NULL REFERENCES employees(id),
  suggested_grade     grade NOT NULL,
  suggestion_reasons  jsonb NOT NULL,
  grade               grade,
  comment             text,
  rated_by            text REFERENCES users(id),
  rated_at            timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_id, employee_id),
  CHECK (grade IS NULL OR (grade <> 'C' AND grade = suggested_grade) OR coalesce(btrim(comment), '') <> '')
);
CREATE INDEX monthly_ratings_rater ON monthly_ratings (period_id, rater_employee_id);

CREATE FUNCTION monthly_ratings_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT status FROM rating_periods WHERE id = coalesce(NEW.period_id, OLD.period_id)) = 'CLOSED'
     AND current_setting('app.allow_closed_period_edit', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Kỳ xếp loại đã chốt';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER monthly_ratings_lock BEFORE INSERT OR UPDATE OR DELETE ON monthly_ratings
  FOR EACH ROW EXECUTE FUNCTION monthly_ratings_lock();
