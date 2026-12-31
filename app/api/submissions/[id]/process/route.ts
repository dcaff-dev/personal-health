
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { secretary } from "@/lib/ai/roles/secretary";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const TIMEZONE = "America/New_York";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(
  _request: Request,
  context: RouteContext,
) {
  let submissionId: string | null = null;
  let userId: string | null = null;

  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 },
      );
    }

    userId = session.user.id;

    const { id } = await context.params;
    submissionId = id;

    if (!isUuid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid submission ID." },
        { status: 400 },
      );
    }

    const sql = getDb();

    const claimed = await sql`
      UPDATE raw_submissions
      SET
        processing_status = 'processing',
        processing_error = NULL
      WHERE id = ${id}
        AND user_id = ${userId}
        AND processing_status IN ('pending', 'failed', 'needs_review')
        AND NOT EXISTS (
          SELECT 1
          FROM health_records
          WHERE raw_submission_id = ${id}
            AND user_id = ${userId}
        )
      RETURNING id, original_text, submitted_at
    `;

    if (claimed.length === 0) {
      const existing = await sql`
        SELECT
          processing_status,
          EXISTS (
            SELECT 1
            FROM health_records
            WHERE raw_submission_id = raw_submissions.id
              AND user_id = ${userId}
          ) AS has_records
        FROM raw_submissions
        WHERE id = ${id}
          AND user_id = ${userId}
        LIMIT 1
      `;

      if (existing.length === 0) {
        return NextResponse.json(
          { success: false, message: "Submission not found." },
          { status: 404 },
        );
      }

      if (existing[0].processing_status === "processing") {
        return NextResponse.json(
          { success: false, message: "Submission is already processing." },
          { status: 409 },
        );
      }

      if (existing[0].has_records) {
        return NextResponse.json(
          { success: false, message: "Records already exist for this submission. Processing was stopped to prevent duplicates." },
          { status: 409 },
        );
      }

      return NextResponse.json(
        { success: false, message: "Submission could not be claimed." },
        { status: 409 },
      );
    }

    const submission = claimed[0];
    const originalText =
      typeof submission.original_text === "string"
        ? submission.original_text
        : "";

    if (!originalText.trim()) {
      await sql`
        UPDATE raw_submissions
        SET
          processing_status = 'failed',
          processing_error = 'The original submission is empty.'
        WHERE id = ${id}
          AND user_id = ${userId}
          AND processing_status = 'processing'
      `;

      return NextResponse.json(
        { success: false, message: "The original submission is empty." },
        { status: 400 },
      );
    }

    const submittedAt = new Date(
      submission.submitted_at as string | Date,
    );

    if (Number.isNaN(submittedAt.getTime())) {
      throw new Error("The submission timestamp is invalid.");
    }

    const extraction = await secretary.extract({
      originalText,
      submittedAt: submittedAt.toISOString(),
      timezone: TIMEZONE,
    });

    const candidates = extraction.candidates.map((candidate) => ({
      ...candidate,
      status: "pending_review",
      record_id: null,
    }));

    const needsReview =
      candidates.length === 0 ||
      candidates.some((candidate) => !candidate.ready_for_review) ||
      extraction.unresolved.length > 0 ||
      extraction.line_issues.length > 0;

    const processingMetadata = {
      engine: extraction.engine,
      version: extraction.version,
      provider: secretary.id,
      extraction_provider: "unified-local-extractor",
      status: needsReview ? "needs_review" : "ready_for_review",
      processed_at: new Date().toISOString(),
      timezone: TIMEZONE,
      summary: extraction.summary,
      semantic_summary: extraction.semantic_summary,
      line_issues: extraction.line_issues,
      candidates,
      observations: extraction.observations,
      relationships: extraction.relationships,
      unresolved: extraction.unresolved,
    };

    const finalized = await sql`
      UPDATE raw_submissions
      SET
        processing_status = 'needs_review',
        processing_error = NULL,
        source_metadata =
          COALESCE(source_metadata, '{}'::jsonb)
          ||
          jsonb_build_object(
            'processing',
            ${JSON.stringify(processingMetadata)}::jsonb
          )
      WHERE id = ${id}
        AND user_id = ${userId}
        AND processing_status = 'processing'
      RETURNING id, processing_status
    `;

    if (finalized.length === 0) {
      throw new Error("The extraction could not be saved.");
    }

    return NextResponse.json({
      success: true,
      submissionId: finalized[0].id,
      processingStatus: finalized[0].processing_status,
      createdCandidateCount: candidates.length,
      readyCandidateCount: candidates.filter(
        (candidate) => candidate.ready_for_review,
      ).length,
      eventCount: extraction.semantic_summary.event_count,
      observationCount: extraction.semantic_summary.observation_count,
      unresolvedCount: extraction.semantic_summary.unresolved_count,
      summary: extraction.summary,
      semanticSummary: extraction.semantic_summary,
      message: "Extraction saved. Review the proposed records before approval.",
    });
  } catch (error) {
    console.error(
      "Submission processing failed:",
      error instanceof Error ? error.message : "Unknown error",
    );

    if (submissionId && userId) {
      try {
        const sql = getDb();

        await sql`
          UPDATE raw_submissions
          SET
            processing_status = 'failed',
            processing_error = ${(
              error instanceof Error
                ? error.message
                : "Unknown processing error"
            ).slice(0, 1000)}
          WHERE id = ${submissionId}
            AND user_id = ${userId}
            AND processing_status = 'processing'
        `;
      } catch (recoveryError) {
        console.error("Could not restore submission status:", recoveryError);
      }
    }

    return NextResponse.json(
      { success: false, message: "Unable to process this submission." },
      { status: 500 },
    );
  }
}
