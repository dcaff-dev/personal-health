BEGIN;

-- =========================================================
-- 1. Add account ownership columns
-- =========================================================

ALTER TABLE public.health_records
ADD COLUMN IF NOT EXISTS user_id UUID;

ALTER TABLE public.record_links
ADD COLUMN IF NOT EXISTS user_id UUID;

ALTER TABLE public.record_revisions
ADD COLUMN IF NOT EXISTS user_id UUID;

ALTER TABLE public.goals
ADD COLUMN IF NOT EXISTS user_id UUID;

ALTER TABLE public.score_snapshots
ADD COLUMN IF NOT EXISTS user_id UUID;


-- =========================================================
-- 2. Create account ownership indexes
-- =========================================================

CREATE UNIQUE INDEX IF NOT EXISTS
  raw_submissions_user_id_id_unique
ON public.raw_submissions (user_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS
  health_records_user_id_id_unique
ON public.health_records (user_id, id);

CREATE INDEX IF NOT EXISTS
  health_records_user_date_idx
ON public.health_records (user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS
  record_links_user_idx
ON public.record_links (user_id);

CREATE INDEX IF NOT EXISTS
  record_revisions_user_record_idx
ON public.record_revisions (user_id, record_id, created_at DESC);

CREATE INDEX IF NOT EXISTS
  goals_user_status_idx
ON public.goals (user_id, status);

CREATE INDEX IF NOT EXISTS
  score_snapshots_user_date_idx
ON public.score_snapshots (user_id, score_date DESC);


-- =========================================================
-- 3. Add direct account ownership constraints
-- =========================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'health_records_user_id_fkey'
      AND conrelid = 'public.health_records'::regclass
  ) THEN
    ALTER TABLE public.health_records
    ADD CONSTRAINT health_records_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES neon_auth."user"(id)
    ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'record_links_user_id_fkey'
      AND conrelid = 'public.record_links'::regclass
  ) THEN
    ALTER TABLE public.record_links
    ADD CONSTRAINT record_links_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES neon_auth."user"(id)
    ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'record_revisions_user_id_fkey'
      AND conrelid = 'public.record_revisions'::regclass
  ) THEN
    ALTER TABLE public.record_revisions
    ADD CONSTRAINT record_revisions_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES neon_auth."user"(id)
    ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'goals_user_id_fkey'
      AND conrelid = 'public.goals'::regclass
  ) THEN
    ALTER TABLE public.goals
    ADD CONSTRAINT goals_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES neon_auth."user"(id)
    ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'score_snapshots_user_id_fkey'
      AND conrelid = 'public.score_snapshots'::regclass
  ) THEN
    ALTER TABLE public.score_snapshots
    ADD CONSTRAINT score_snapshots_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES neon_auth."user"(id)
    ON DELETE RESTRICT;
  END IF;
END $$;


-- =========================================================
-- 4. Ensure structured records match their source owner
-- =========================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'health_records_user_submission_fkey'
      AND conrelid = 'public.health_records'::regclass
  ) THEN
    ALTER TABLE public.health_records
    ADD CONSTRAINT health_records_user_submission_fkey
    FOREIGN KEY (user_id, raw_submission_id)
    REFERENCES public.raw_submissions (user_id, id)
    ON DELETE RESTRICT;
  END IF;
END $$;


-- =========================================================
-- 5. Ensure record links cannot cross account boundaries
-- =========================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'record_links_source_owner_fkey'
      AND conrelid = 'public.record_links'::regclass
  ) THEN
    ALTER TABLE public.record_links
    ADD CONSTRAINT record_links_source_owner_fkey
    FOREIGN KEY (user_id, source_record_id)
    REFERENCES public.health_records (user_id, id)
    ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'record_links_related_owner_fkey'
      AND conrelid = 'public.record_links'::regclass
  ) THEN
    ALTER TABLE public.record_links
    ADD CONSTRAINT record_links_related_owner_fkey
    FOREIGN KEY (user_id, related_record_id)
    REFERENCES public.health_records (user_id, id)
    ON DELETE RESTRICT;
  END IF;
END $$;


-- =========================================================
-- 6. Ensure revisions belong to their record's owner
-- =========================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'record_revisions_record_owner_fkey'
      AND conrelid = 'public.record_revisions'::regclass
  ) THEN
    ALTER TABLE public.record_revisions
    ADD CONSTRAINT record_revisions_record_owner_fkey
    FOREIGN KEY (user_id, record_id)
    REFERENCES public.health_records (user_id, id)
    ON DELETE RESTRICT;
  END IF;
END $$;


-- =========================================================
-- 7. Create account-specific settings
-- =========================================================

CREATE TABLE IF NOT EXISTS public.account_settings (
  user_id UUID PRIMARY KEY
    REFERENCES neon_auth."user"(id)
    ON DELETE RESTRICT,

  display_name TEXT,

  timezone TEXT NOT NULL DEFAULT 'America/New_York',

  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,

  notification_settings JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;