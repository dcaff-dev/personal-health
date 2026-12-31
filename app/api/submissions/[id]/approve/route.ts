
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import { evaluateReviewReadiness } from "@/lib/processing/review-readiness";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

export async function POST(
  request: Request,
  context: RouteContext,
) {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 },
      );
    }

    const { id } = await context.params;

    if (!isUuid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid submission ID." },
        { status: 400 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON body." },
        { status: 400 },
      );
    }

    if (
      !isObject(body) ||
      !Number.isInteger(body.candidateIndex) ||
      (body.candidateIndex as number) < 0
    ) {
      return NextResponse.json(
        { success: false, message: "A valid candidate index is required." },
        { status: 400 },
      );
    }

    const candidateIndex = body.candidateIndex as number;
    const userId = session.user.id;
    const sql = getDb();

    // Read and validate the exact candidate before claiming it.
    const submissions = await sql`
      SELECT
        id,
        source_metadata,
        submitted_at
      FROM raw_submissions
      WHERE id = ${id}
        AND user_id = ${userId}
      LIMIT 1
    `;

    if (submissions.length === 0) {
      return NextResponse.json(
        { success: false, message: "Submission not found." },
        { status: 404 },
      );
    }

    const metadata = submissions[0].source_metadata;

    if (!isObject(metadata) || !isObject(metadata.processing)) {
      return NextResponse.json(
        { success: false, message: "No processed submission is available." },
        { status: 409 },
      );
    }

    const processing = metadata.processing;

    if (!Array.isArray(processing.candidates)) {
      return NextResponse.json(
        { success: false, message: "No extracted candidates are available." },
        { status: 409 },
      );
    }

    if (candidateIndex >= processing.candidates.length) {
      return NextResponse.json(
        { success: false, message: "Candidate not found." },
        { status: 404 },
      );
    }

    const candidate = processing.candidates[candidateIndex];

    if (!isObject(candidate)) {
      return NextResponse.json(
        { success: false, message: "Candidate data is invalid." },
        { status: 409 },
      );
    }

    if (
      candidate.status === "approved" ||
      candidate.status === "approving"
    ) {
      return NextResponse.json(
        { success: false, message: "This candidate has already been approved or is being approved." },
        { status: 409 },
      );
    }

    const readiness = evaluateReviewReadiness({
      record_type: candidate.record_type,
      title: candidate.title,
      occurred_on: candidate.occurred_on,
      date_source: candidate.date_provenance ?? candidate.date_source,
      numeric_value: candidate.numeric_value,
      numeric_unit: candidate.numeric_unit,
      issues: candidate.issues,
      warnings: candidate.warnings,
      classification: candidate.classification,
      record_kind: candidate.record_kind,
      confidence: candidate.confidence,
    });

    if (!readiness.ready || candidate.ready_for_review !== true) {
      return NextResponse.json(
        {
          success: false,
          message: "This candidate still needs review.",
          blocking_reasons: readiness.blocking_reasons,
        },
        { status: 409 },
      );
    }

    const components = Array.isArray(candidate.components)
      ? candidate.components
      : [];

    for (const component of components) {
      if (
        !isObject(component) ||
        typeof component.component_type !== "string" ||
        ![
          "exercise",
          "set",
          "interval",
          "measurement",
          "ingredient",
          "item",
          "phase",
          "note",
          "other",
        ].includes(component.component_type) ||
        (
          component.parent_component_id !== undefined &&
          component.parent_component_id !== null
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "A component is invalid or contains an unsupported parent relationship. Review the extraction before approval.",
          },
          { status: 400 },
        );
      }
    }

    const occurredOn = candidate.occurred_on;
    const dateSource =
      candidate.date_provenance ?? candidate.date_source;

    if (
      typeof occurredOn !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)
    ) {
      return NextResponse.json(
        { success: false, message: "A valid occurrence date is required." },
        { status: 400 },
      );
    }

    const componentJson = JSON.stringify(
      components.map((component, index) => ({
        component_type: component.component_type,
        name: typeof component.name === "string" ? component.name : null,
        position: Number.isInteger(component.position)
          ? component.position
          : index,
        data: isObject(component.data) ? component.data : {},
        source_excerpt:
          typeof component.source_excerpt === "string"
            ? component.source_excerpt
            : candidate.source_excerpt ?? candidate.original_line ?? null,
        value_status:
          typeof component.value_status === "string"
            ? component.value_status
            : "reported",
        confidence:
          typeof component.confidence === "number"
            ? component.confidence
            : candidate.confidence,
      })),
    );

    const payload = JSON.stringify({
      approved_from_submission: true,
      extraction_engine: processing.engine ?? null,
      extraction_version: processing.version ?? null,
      extraction_provider: processing.provider ?? null,
      source_line_number: candidate.line_number ?? null,
      original_line: candidate.original_line ?? null,
      category: isObject(candidate.classification)
        ? candidate.classification.category ?? null
        : null,
      subcategory: isObject(candidate.classification)
        ? candidate.classification.subcategory ?? null
        : null,
      classification: candidate.classification ?? null,
      attributes: candidate.attributes ?? [],
      warnings: candidate.warnings ?? [],
      confidence: candidate.confidence ?? null,
      components_count: components.length,
    });

    // A single SQL statement keeps record, components, and candidate
    // finalization atomic. A failed component insert rolls everything back.
    const rows = await sql`
      WITH claimed AS (
        UPDATE raw_submissions
        SET source_metadata = jsonb_set(
          source_metadata,
          ARRAY[
            'processing',
            'candidates',
            ${String(candidateIndex)},
            'status'
          ],
          '"approving"'::jsonb,
          true
        )
        WHERE id = ${id}
          AND user_id = ${userId}
          AND source_metadata #>> ARRAY[
            'processing',
            'candidates',
            ${String(candidateIndex)},
            'ready_for_review'
          ] = 'true'
          AND COALESCE(
            source_metadata #>> ARRAY[
              'processing',
              'candidates',
              ${String(candidateIndex)},
              'status'
            ],
            'pending_review'
          ) = 'pending_review'
          AND NOT EXISTS (
            SELECT 1
            FROM health_records
            WHERE raw_submission_id = ${id}
              AND user_id = ${userId}
              AND payload->>'approved_candidate_id' =
                ${String(candidate.candidate_id ?? `candidate-${candidateIndex}`)}
          )
        RETURNING id, source_metadata
      ),
      candidate_data AS (
        SELECT
          id AS submission_id,
          source_metadata,
          source_metadata #> ARRAY[
            'processing',
            'candidates',
            ${String(candidateIndex)}
          ] AS candidate
        FROM claimed
      ),
      inserted AS (
        INSERT INTO health_records (
          user_id,
          record_type,
          record_kind,
          date_source,
          source_excerpt,
          title,
          occurred_at,
          timezone,
          numeric_value,
          numeric_unit,
          value_status,
          confidence,
          source,
          payload,
          raw_submission_id,
          status
        )
        SELECT
          ${userId},
          candidate->>'record_type',
          candidate->>'record_kind',
          COALESCE(
            candidate->>'date_provenance',
            candidate->>'date_source',
            'unknown'
          ),
          COALESCE(
            candidate->>'source_excerpt',
            candidate->>'original_line'
          ),
          NULLIF(candidate->>'title', ''),
          (
            (candidate->>'occurred_on')::date
            + TIME '12:00:00'
          ) AT TIME ZONE 'America/New_York',
          'America/New_York',
          CASE
            WHEN candidate->>'numeric_value' IS NULL
              OR candidate->>'numeric_value' = ''
            THEN NULL
            ELSE (candidate->>'numeric_value')::double precision
          END,
          NULLIF(candidate->>'numeric_unit', ''),
          COALESCE(candidate->>'value_status', 'reported'),
          NULLIF(candidate->>'confidence', '')::double precision,
          'manual',
          ${payload}::jsonb
            || jsonb_build_object(
              'approved_candidate_id',
              COALESCE(
                candidate->>'candidate_id',
                'candidate-' || ${String(candidateIndex)}
              )
            ),
          submission_id,
          'active'
        FROM candidate_data
        RETURNING *
      ),
      inserted_components AS (
        INSERT INTO record_components (
          user_id,
          record_id,
          parent_component_id,
          component_type,
          name,
          position,
          data,
          source_excerpt,
          value_status,
          confidence
        )
        SELECT
          ${userId},
          inserted.id,
          NULL,
          component->>'component_type',
          NULLIF(component->>'name', ''),
          COALESCE((component->>'position')::integer, 0),
          COALESCE(component->'data', '{}'::jsonb),
          component->>'source_excerpt',
          COALESCE(component->>'value_status', 'unknown'),
          NULLIF(component->>'confidence', '')::numeric
        FROM inserted
        CROSS JOIN LATERAL jsonb_array_elements(
          ${componentJson}::jsonb
        ) AS component
        RETURNING id
      ),
      updated_metadata AS (
        SELECT
          candidate_data.submission_id,
          jsonb_set(
            jsonb_set(
              candidate_data.source_metadata,
              ARRAY[
                'processing',
                'candidates',
                ${String(candidateIndex)},
                'status'
              ],
              '"approved"'::jsonb,
              true
            ),
            ARRAY[
              'processing',
              'candidates',
              ${String(candidateIndex)},
              'record_id'
            ],
            to_jsonb(inserted.id::text),
            true
          ) AS metadata,
          inserted.id AS record_id
        FROM candidate_data
        INNER JOIN inserted ON true
      ),
      finalized AS (
        UPDATE raw_submissions AS submission
        SET
          source_metadata = updated_metadata.metadata,
          processing_status = CASE
            WHEN NOT EXISTS (
              SELECT 1
              FROM jsonb_array_elements(
                updated_metadata.metadata #> '{processing,candidates}'
              ) AS remaining(candidate)
              WHERE COALESCE(
                remaining.candidate->>'status',
                'pending_review'
              ) <> 'approved'
            )
            THEN 'processed'
            ELSE 'needs_review'
          END,
          processing_error = NULL
        FROM updated_metadata
        WHERE submission.id = updated_metadata.submission_id
          AND submission.user_id = ${userId}
        RETURNING updated_metadata.record_id
      )
      SELECT
        record.id,
        record.record_type,
        record.record_kind,
        record.date_source,
        record.source_excerpt,
        record.title,
        record.occurred_at,
        record.numeric_value,
        record.numeric_unit,
        record.value_status,
        record.confidence,
        record.source,
        record.payload,
        record.raw_submission_id,
        (SELECT COUNT(*) FROM inserted_components)::integer
          AS components_created
      FROM inserted AS record
      INNER JOIN finalized ON finalized.record_id = record.id
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "The candidate could not be claimed. It may have changed, already been approved, or no longer be ready.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Candidate approved and saved.",
      record: rows[0],
    });
  } catch (error) {
    console.error(
      "Candidate approval failed:",
      error instanceof Error ? error.message : error,
    );

    return NextResponse.json(
      {
        success: false,
        message: "The candidate could not be approved. No partial approval was committed.",
      },
      { status: 500 },
    );
  }
}
