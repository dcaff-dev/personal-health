
import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";

loadEnvConfig(process.cwd());

async function main() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing from .env.local.");
  }

  const sql = neon(databaseUrl);

  console.log("\nPERSONAL TRACKER: DATABASE INTEGRITY CHECK\n");

  const requiredColumns = await sql`
    SELECT
      column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'health_records'
      AND column_name IN (
        'record_kind',
        'date_source',
        'source_excerpt'
      )
    ORDER BY column_name
  `;

  const requiredTables = await sql`
    SELECT
      table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN (
        'health_records',
        'raw_submissions',
        'record_links',
        'record_revisions',
        'record_components'
      )
      AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;

  const recordCounts = await sql`
    SELECT
      COUNT(*)::int AS total_records,
      COUNT(*) FILTER (
        WHERE record_kind = 'event'
      )::int AS event_records,
      COUNT(*) FILTER (
        WHERE record_kind = 'observation'
      )::int AS observation_records,
      COUNT(*) FILTER (
        WHERE status = 'active'
      )::int AS active_records
    FROM health_records
  `;

  const submissionCounts = await sql`
    SELECT
      COUNT(*)::int AS total_submissions,
      COUNT(*) FILTER (
        WHERE processing_status = 'needs_review'
      )::int AS awaiting_review,
      COUNT(*) FILTER (
        WHERE processing_status = 'processed'
      )::int AS processed_submissions
    FROM raw_submissions
  `;

  const relationshipCount = await sql`
    SELECT COUNT(*)::int AS total_links
    FROM record_links
  `;

  const revisionCount = await sql`
    SELECT COUNT(*)::int AS total_revisions
    FROM record_revisions
  `;

  const componentCount = await sql`
    SELECT
      COUNT(*)::int AS total_components,
      COUNT(*) FILTER (
        WHERE parent_component_id IS NULL
      )::int AS root_components,
      COUNT(*) FILTER (
        WHERE parent_component_id IS NOT NULL
      )::int AS nested_components
    FROM record_components
  `;

  const invalidComponents = await sql`
    SELECT COUNT(*)::int AS invalid_components
    FROM record_components AS component
    LEFT JOIN health_records AS record
      ON record.id = component.record_id
      AND record.user_id = component.user_id
    WHERE record.id IS NULL
       OR record.record_kind <> 'event'
  `;

  const invalidLinks = await sql`
    SELECT COUNT(*)::int AS invalid_links
    FROM record_links AS link
    LEFT JOIN health_records AS source
      ON source.id = link.source_record_id
      AND source.user_id = link.user_id
    LEFT JOIN health_records AS related
      ON related.id = link.related_record_id
      AND related.user_id = link.user_id
    WHERE source.id IS NULL
       OR related.id IS NULL
  `;

  const expectedTables = [
    "health_records",
    "raw_submissions",
    "record_links",
    "record_revisions",
    "record_components",
  ];

  const actualTables = requiredTables.map((row) => row.table_name);
  const expectedColumns = [
    "record_kind",
    "date_source",
    "source_excerpt",
  ];

  const actualColumns = requiredColumns.map((row) => row.column_name);

  console.log("Schema:");
  for (const table of expectedTables) {
    console.log(
      `${actualTables.includes(table) ? "PASS" : "FAIL"} table: ${table}`,
    );
  }

  for (const column of expectedColumns) {
    console.log(
      `${actualColumns.includes(column) ? "PASS" : "FAIL"} health_records.${column}`,
    );
  }

  console.log("\nRecord totals:");
  console.log(`All records: ${recordCounts[0].total_records}`);
  console.log(`Active records: ${recordCounts[0].active_records}`);
  console.log(`Events: ${recordCounts[0].event_records}`);
  console.log(`Observations: ${recordCounts[0].observation_records}`);

  console.log("\nSubmission totals:");
  console.log(`All submissions: ${submissionCounts[0].total_submissions}`);
  console.log(`Awaiting review: ${submissionCounts[0].awaiting_review}`);
  console.log(`Processed: ${submissionCounts[0].processed_submissions}`);

  console.log("\nRelated data:");
  console.log(`Record links: ${relationshipCount[0].total_links}`);
  console.log(`Revisions: ${revisionCount[0].total_revisions}`);
  console.log(`Components: ${componentCount[0].total_components}`);
  console.log(`Root components: ${componentCount[0].root_components}`);
  console.log(`Nested components: ${componentCount[0].nested_components}`);

  console.log("\nIntegrity:");
  console.log(`Invalid components: ${invalidComponents[0].invalid_components}`);
  console.log(`Invalid links: ${invalidLinks[0].invalid_links}`);

  const schemaOkay =
    expectedTables.every((table) => actualTables.includes(table)) &&
    expectedColumns.every((column) => actualColumns.includes(column));

  const integrityOkay =
    invalidComponents[0].invalid_components === 0 &&
    invalidLinks[0].invalid_links === 0;

  if (!schemaOkay || !integrityOkay) {
    throw new Error(
      "Integrity check failed. Do not delete files or run cleanup scripts.",
    );
  }

  console.log("\nPASS: Database schema and relationship integrity checks passed.");
  console.log("No records were modified.");
}

main().catch((error) => {
  console.error(
    "\nVerification failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
