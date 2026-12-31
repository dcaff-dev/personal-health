
import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";

loadEnvConfig(process.cwd());

async function main() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing from .env.local.");
  }

  const sql = neon(databaseUrl);

  console.log("Checking migration prerequisites...");

  const existing = await sql`
    SELECT
      EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'health_records'
      ) AS health_records_exists,
      EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'record_components'
      ) AS components_exist,
      EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'health_records'
          AND column_name = 'record_kind'
      ) AS record_kind_exists
  `;

  if (!existing[0].health_records_exists) {
    throw new Error("health_records table is missing. Migration stopped.");
  }

  if (
    existing[0].components_exist &&
    existing[0].record_kind_exists
  ) {
    console.log("Migration 005 appears to have already been applied.");
    return;
  }

  console.log("Applying migration 005 in one transaction...");

  await sql.transaction([
    sql`
      ALTER TABLE public.health_records
        ADD COLUMN IF NOT EXISTS record_kind TEXT NOT NULL DEFAULT 'event',
        ADD COLUMN IF NOT EXISTS date_source TEXT NOT NULL DEFAULT 'unknown',
        ADD COLUMN IF NOT EXISTS source_excerpt TEXT
    `,

    sql`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'health_records_record_kind_check'
            AND conrelid = 'public.health_records'::regclass
        ) THEN
          ALTER TABLE public.health_records
            ADD CONSTRAINT health_records_record_kind_check
            CHECK (record_kind IN ('event', 'observation'));
        END IF;

        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'health_records_date_source_check'
            AND conrelid = 'public.health_records'::regclass
        ) THEN
          ALTER TABLE public.health_records
            ADD CONSTRAINT health_records_date_source_check
            CHECK (
              date_source IN ('explicit', 'relative', 'inferred', 'unknown')
            );
        END IF;
      END
      $$
    `,

    sql`
      CREATE INDEX IF NOT EXISTS health_records_kind_date_idx
      ON public.health_records (user_id, record_kind, occurred_at DESC)
    `,

    sql`
      CREATE INDEX IF NOT EXISTS health_records_user_kind_idx
      ON public.health_records (user_id, record_kind)
    `,

    sql`
      CREATE TABLE IF NOT EXISTS public.record_components (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL
          REFERENCES neon_auth."user"(id)
          ON DELETE RESTRICT,
        record_id UUID NOT NULL,
        parent_component_id UUID,
        component_type TEXT NOT NULL
          CHECK (
            component_type IN (
              'exercise', 'set', 'interval', 'measurement',
              'ingredient', 'item', 'phase', 'note', 'other'
            )
          ),
        name TEXT,
        position INTEGER NOT NULL DEFAULT 0
          CHECK (position >= 0),
        data JSONB NOT NULL DEFAULT '{}'::jsonb
          CHECK (jsonb_typeof(data) = 'object'),
        source_excerpt TEXT,
        value_status TEXT NOT NULL DEFAULT 'unknown'
          CHECK (
            value_status IN ('measured', 'estimated', 'reported', 'unknown')
          ),
        confidence NUMERIC
          CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

        CONSTRAINT record_components_record_owner_fkey
          FOREIGN KEY (user_id, record_id)
          REFERENCES public.health_records(user_id, id)
          ON DELETE RESTRICT,

        CONSTRAINT record_components_parent_not_self_check
          CHECK (
            parent_component_id IS NULL
            OR parent_component_id <> id
          )
      )
    `,

    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS
        record_components_owner_record_id_unique
      ON public.record_components (user_id, record_id, id)
    `,

    sql`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'record_components_parent_owner_fkey'
            AND conrelid = 'public.record_components'::regclass
        ) THEN
          ALTER TABLE public.record_components
            ADD CONSTRAINT record_components_parent_owner_fkey
            FOREIGN KEY (user_id, record_id, parent_component_id)
            REFERENCES public.record_components(user_id, record_id, id)
            ON DELETE RESTRICT;
        END IF;
      END
      $$
    `,

    sql`
      CREATE INDEX IF NOT EXISTS record_components_record_position_idx
      ON public.record_components (user_id, record_id, position)
    `,

    sql`
      CREATE INDEX IF NOT EXISTS record_components_parent_idx
      ON public.record_components (
        user_id,
        record_id,
        parent_component_id
      )
    `,

    sql`
      CREATE OR REPLACE FUNCTION set_record_component_updated_at()
      RETURNS trigger AS $$
      BEGIN
        NEW.updated_at = now();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `,

    sql`
      DROP TRIGGER IF EXISTS record_components_updated_at
      ON public.record_components
    `,

    sql`
      CREATE TRIGGER record_components_updated_at
      BEFORE UPDATE ON public.record_components
      FOR EACH ROW
      EXECUTE FUNCTION set_record_component_updated_at()
    `,
  ]);

  const verification = await sql`
    SELECT
      EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'health_records'
          AND column_name = 'record_kind'
      ) AS record_kind_exists,
      EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'health_records'
          AND column_name = 'date_source'
      ) AS date_source_exists,
      EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'record_components'
      ) AS components_exist
  `;

  if (
    !verification[0].record_kind_exists ||
    !verification[0].date_source_exists ||
    !verification[0].components_exist
  ) {
    throw new Error("Migration verification failed.");
  }

  console.log("Migration 005 applied and verified successfully.");
}

main().catch((error) => {
  console.error(
    "Migration failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
