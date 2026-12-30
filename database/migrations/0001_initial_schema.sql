
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- A single private workspace. Multi-user support is intentionally
-- outside the initial version's scope.

CREATE TABLE IF NOT EXISTS user_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  display_name text,
  timezone text NOT NULL DEFAULT 'America/New_York',
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  notification_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Every original submission is preserved independently of
-- the structured records extracted from it.

CREATE TABLE IF NOT EXISTS raw_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_text text,
  input_method text NOT NULL DEFAULT 'manual'
    CHECK (input_method IN ('manual', 'import', 'screenshot', 'other')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  processing_status text NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'processing', 'processed', 'needs_review', 'failed')),
  processing_error text,
  source_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Flexible structured records. The record_type determines how
-- the JSON payload should be interpreted by the application.

CREATE TABLE IF NOT EXISTS health_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  record_type text NOT NULL CHECK (
    record_type IN (
      'activity',
      'sleep',
      'meal',
      'recovery',
      'performance',
      'measurement',
      'context',
      'hydration',
      'supplement'
    )
  ),

  title text,
  occurred_at timestamptz NOT NULL,
  ended_at timestamptz,
  timezone text,

  -- A common numeric value when the record has one.
  numeric_value numeric,
  numeric_unit text,
  numeric_lower_bound numeric,
  numeric_upper_bound numeric,

  value_status text NOT NULL DEFAULT 'reported'
    CHECK (value_status IN ('measured', 'estimated', 'reported', 'unknown')),

  confidence numeric CHECK (
    confidence IS NULL OR (confidence >= 0 AND confidence <= 1)
  ),

  source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'import', 'ai', 'system')),

  -- Category-specific information lives here.
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(payload) = 'object'),

  raw_submission_id uuid REFERENCES raw_submissions(id)
    ON DELETE RESTRICT,

  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived', 'voided')),

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CHECK (ended_at IS NULL OR ended_at >= occurred_at),
  CHECK (
    numeric_lower_bound IS NULL
    OR numeric_upper_bound IS NULL
    OR numeric_lower_bound <= numeric_upper_bound
  )
);

CREATE INDEX IF NOT EXISTS health_records_type_date_idx
  ON health_records (record_type, occurred_at DESC);

CREATE INDEX IF NOT EXISTS health_records_date_idx
  ON health_records (occurred_at DESC);

CREATE INDEX IF NOT EXISTS health_records_status_idx
  ON health_records (status);

CREATE INDEX IF NOT EXISTS health_records_submission_idx
  ON health_records (raw_submission_id);

CREATE INDEX IF NOT EXISTS health_records_payload_idx
  ON health_records USING gin (payload);

-- Records can be connected to other records.
-- Example: a performance result linked to preceding training sessions.

CREATE TABLE IF NOT EXISTS record_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_record_id uuid NOT NULL REFERENCES health_records(id)
    ON DELETE RESTRICT,
  related_record_id uuid NOT NULL REFERENCES health_records(id)
    ON DELETE RESTRICT,
  relationship text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CHECK (source_record_id <> related_record_id),
  UNIQUE (source_record_id, related_record_id, relationship)
);

CREATE INDEX IF NOT EXISTS record_links_source_idx
  ON record_links (source_record_id);

CREATE INDEX IF NOT EXISTS record_links_related_idx
  ON record_links (related_record_id);

-- Every structured-record correction gets an audit entry.
-- Previous and new versions are retained as JSON snapshots.

CREATE TABLE IF NOT EXISTS record_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id uuid NOT NULL REFERENCES health_records(id)
    ON DELETE RESTRICT,
  previous_record jsonb NOT NULL,
  new_record jsonb NOT NULL,
  change_reason text,
  changed_by text NOT NULL DEFAULT 'user'
    CHECK (changed_by IN ('user', 'system', 'ai')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS record_revisions_record_idx
  ON record_revisions (record_id, created_at DESC);

-- Goals are versionable over time and can be numeric or descriptive.

CREATE TABLE IF NOT EXISTS goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  goal_category text,
  goal_horizon text NOT NULL DEFAULT 'short_term'
    CHECK (
      goal_horizon IN (
        'long_term',
        'medium_term',
        'short_term',
        'lifestyle'
      )
    ),
  target jsonb NOT NULL DEFAULT '{}'::jsonb,
  starts_at date,
  ends_at date,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'paused', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS goals_status_idx
  ON goals (status);

-- Historical score snapshots. The algorithm version makes it
-- possible to distinguish scores produced by different formulas.

CREATE TABLE IF NOT EXISTS score_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  score_date date NOT NULL,
  score_category text NOT NULL,
  score numeric NOT NULL CHECK (score >= 0 AND score <= 100),
  algorithm_version text NOT NULL,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_confidence numeric CHECK (
    data_confidence IS NULL OR
    (data_confidence >= 0 AND data_confidence <= 1)
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS score_snapshots_date_idx
  ON score_snapshots (score_date DESC, score_category);

-- Automatically update updated_at on editable tables.

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS user_settings_updated_at ON user_settings;
CREATE TRIGGER user_settings_updated_at
  BEFORE UPDATE ON user_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS health_records_updated_at ON health_records;
CREATE TRIGGER health_records_updated_at
  BEFORE UPDATE ON health_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS goals_updated_at ON goals;
CREATE TRIGGER goals_updated_at
  BEFORE UPDATE ON goals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Create the single workspace settings row if it does not exist.

INSERT INTO user_settings (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;
