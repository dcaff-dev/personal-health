
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { evaluateReviewReadiness } from "@/lib/processing/review-readiness";
import type { RecordType } from "@/lib/types";
import type { DateSource, RecordKind } from "@/lib/records/component-types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const RECORD_TYPES: RecordType[] = [
  "activity",
  "sleep",
  "meal",
  "recovery",
  "performance",
  "measurement",
  "context",
  "hydration",
  "supplement",
];

const DATE_SOURCES: DateSource[] = [
  "explicit",
  "relative",
  "inferred",
  "unknown",
];

const RECORD_KINDS: RecordKind[] = [
  "event",
  "observation",
];

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(`${value}T12:00:00.000Z`);

  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function getCandidates(metadata: unknown): unknown[] {
  if (!isObject(metadata)) return [];

  const processing = metadata.processing;

  if (!isObject(processing) || !Array.isArray(processing.candidates)) {
    return [];
  }

  return processing.candidates;
}

export async function GET(
  _request: Request,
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

    const sql = getDb();

    const rows = await sql`
      SELECT
        id,
        original_text,
        submitted_at,
        processing_status,
        processing_error,
        source_metadata,
        created_at
      FROM raw_submissions
      WHERE id = ${id}
        AND user_id = ${session.user.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Submission not found." },
        { status: 404 },
      );
    }

    const submission = rows[0];
    const metadata = submission.source_metadata ?? {};
    const processing = isObject(metadata)
      ? metadata.processing
      : null;

    return NextResponse.json({
      success: true,
      submission: {
        id: submission.id,
        original_text: submission.original_text,
        submitted_at: submission.submitted_at,
        processing_status: submission.processing_status,
        processing_error: submission.processing_error,
        created_at: submission.created_at,
      },
      processing: isObject(processing) ? processing : null,
      candidates: getCandidates(metadata),
    });
  } catch (error) {
    console.error("Submission review retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Review data could not be retrieved." },
      { status: 500 },
    );
  }
}

export async function PATCH(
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
        { success: false, message: "Invalid JSON request." },
        { status: 400 },
      );
    }

    if (
      !isObject(body) ||
      !Number.isInteger(body.candidateIndex) ||
      (body.candidateIndex as number) < 0 ||
      !isObject(body.changes)
    ) {
      return NextResponse.json(
        { success: false, message: "A candidate index and changes object are required." },
        { status: 400 },
      );
    }

    const allowedFields = new Set([
      "record_type",
      "record_kind",
      "date_source",
      "occurred_on",
      "title",
      "numeric_value",
      "numeric_unit",
    ]);

    const changes = body.changes;

    if (
      Object.keys(changes).length === 0 ||
      Object.keys(changes).some((key) => !allowedFields.has(key))
    ) {
      return NextResponse.json(
        { success: false, message: "The changes contain unsupported fields." },
        { status: 400 },
      );
    }

    if (
      changes.record_type !== undefined &&
      !RECORD_TYPES.includes(changes.record_type as RecordType)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid record type." },
        { status: 400 },
      );
    }

    if (
      changes.record_kind !== undefined &&
      !RECORD_KINDS.includes(changes.record_kind as RecordKind)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid record kind." },
        { status: 400 },
      );
    }

    if (
      changes.date_source !== undefined &&
      !DATE_SOURCES.includes(changes.date_source as DateSource)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid date provenance." },
        { status: 400 },
      );
    }

    if (
      changes.occurred_on !== undefined &&
      (
        typeof changes.occurred_on !== "string" ||
        !validDate(changes.occurred_on)
      )
    ) {
      return NextResponse.json(
        { success: false, message: "A valid YYYY-MM-DD date is required." },
        { status: 400 },
      );
    }

    if (
      changes.title !== undefined &&
      (
        typeof changes.title !== "string" ||
        !changes.title.trim() ||
        changes.title.length > 500
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Title must contain 1 to 500 characters." },
        { status: 400 },
      );
    }

    if (
      changes.numeric_value !== undefined &&
      changes.numeric_value !== null &&
      (
        typeof changes.numeric_value !== "number" ||
        !Number.isFinite(changes.numeric_value)
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Numeric value must be finite or null." },
        { status: 400 },
      );
    }

    if (
      changes.numeric_unit !== undefined &&
      changes.numeric_unit !== null &&
      (
        typeof changes.numeric_unit !== "string" ||
        changes.numeric_unit.length > 50
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Numeric unit must be 50 characters or fewer." },
        { status: 400 },
      );
    }

    const sql = getDb();
    const rows = await sql`
      SELECT source_metadata, processing_status
      FROM raw_submissions
      WHERE id = ${id}
        AND user_id = ${session.user.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Submission not found." },
        { status: 404 },
      );
    }

    if (
      rows[0].processing_status === "processed"
    ) {
      return NextResponse.json(
        { success: false, message: "An approved submission cannot be edited." },
        { status: 409 },
      );
    }

    const metadata = rows[0].source_metadata ?? {};
    const processing = isObject(metadata) && isObject(metadata.processing)
      ? metadata.processing
      : null;

    if (!processing || !Array.isArray(processing.candidates)) {
      return NextResponse.json(
        { success: false, message: "No extracted candidates are available." },
        { status: 409 },
      );
    }

    const index = body.candidateIndex as number;

    if (index >= processing.candidates.length) {
      return NextResponse.json(
        { success: false, message: "Candidate not found." },
        { status: 404 },
      );
    }

    const originalCandidate = processing.candidates[index];

    if (!isObject(originalCandidate)) {
      return NextResponse.json(
        { success: false, message: "Candidate data is invalid." },
        { status: 409 },
      );
    }

    if (
      originalCandidate.status === "approved" ||
      originalCandidate.status === "approving"
    ) {
      return NextResponse.json(
        { success: false, message: "An approved or approving candidate cannot be edited." },
        { status: 409 },
      );
    }

    const updatedCandidate: Record<string, unknown> = {
      ...originalCandidate,
      ...changes,
    };

    // Keep classification and the visible record type consistent.
    if (
      changes.record_type !== undefined &&
      isObject(originalCandidate.classification)
    ) {
      updatedCandidate.classification = {
        ...originalCandidate.classification,
        record_type: changes.record_type,
      };
    }

    const readiness = evaluateReviewReadiness(updatedCandidate);

    updatedCandidate.blocking_reasons = readiness.blocking_reasons;
    updatedCandidate.ready_for_review = readiness.ready;
    updatedCandidate.status = "pending_review";

    const updatedCandidates = [...processing.candidates];
    updatedCandidates[index] = updatedCandidate;

    const updatedProcessing = {
      ...processing,
      candidates: updatedCandidates,
      status: updatedCandidates.some(
        (candidate) =>
          !isObject(candidate) ||
          candidate.ready_for_review !== true,
      )
        ? "needs_review"
        : "ready_for_review",
      last_review_edit_at: new Date().toISOString(),
    };

    const updatedMetadata = {
      ...(isObject(metadata) ? metadata : {}),
      processing: updatedProcessing,
    };

    const saved = await sql`
      UPDATE raw_submissions
      SET source_metadata = ${JSON.stringify(updatedMetadata)}::jsonb
      WHERE id = ${id}
        AND user_id = ${session.user.id}
        AND processing_status IN ('needs_review', 'pending', 'failed')
        AND source_metadata = ${JSON.stringify(metadata)}::jsonb
      RETURNING id
    `;

    if (saved.length === 0) {
      return NextResponse.json(
        { success: false, message: "The submission changed during editing. Reload and try again." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      candidate: updatedCandidate,
      readiness,
      message: "Candidate updated and readiness recalculated.",
    });
  } catch (error) {
    console.error("Submission candidate update failed:", error);

    return NextResponse.json(
      { success: false, message: "The candidate could not be updated." },
      { status: 500 },
    );
  }
}
