
import { neon } from "@neondatabase/serverless";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing from .env.local.");
  }

  const sql = neon(databaseUrl);

  console.log("Checking for duplicate record relationships...");

  await sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM record_links
        GROUP BY
          user_id,
          source_record_id,
          related_record_id,
          relationship
        HAVING COUNT(*) > 1
      ) THEN
        RAISE EXCEPTION
          'Duplicate record links exist. Resolve them before applying this migration.';
      END IF;
    END
    $$;
  `;

  console.log("Duplicate check passed. Creating unique index...");

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS
      record_links_unique_relationship_idx
    ON record_links (
      user_id,
      source_record_id,
      related_record_id,
      relationship
    );
  `;

  console.log("Migration 004 applied successfully.");
}

main().catch((error) => {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
});
