
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";

export async function GET() {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          message: "You must be signed in to view submissions.",
        },
        { status: 401 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    const rows = await sql`
      SELECT
        id,
        original_text,
        input_method,
        submitted_at,
        processing_status,
        processing_error,
        source_metadata
      FROM raw_submissions
      WHERE user_id = ${userId}
      ORDER BY submitted_at DESC
      LIMIT 100
    `;

    return NextResponse.json({
      success: true,
      submissions: rows,
    });
  } catch (error) {
    console.error("Submission retrieval failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Submissions could not be retrieved.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          message: "You must be signed in to save submissions.",
        },
        { status: 401 }
      );
    }

    const userId = session.user.id;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "The request must contain valid JSON.",
        },
        { status: 400 }
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("originalText" in body) ||
      typeof body.originalText !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "A text submission is required.",
        },
        { status: 400 }
      );
    }

    const originalText = body.originalText.trim();

    if (!originalText) {
      return NextResponse.json(
        {
          success: false,
          message: "The submission cannot be empty.",
        },
        { status: 400 }
      );
    }

    if (originalText.length > 20000) {
      return NextResponse.json(
        {
          success: false,
          message: "Please keep each submission under 20,000 characters.",
        },
        { status: 413 }
      );
    }

    const sql = getDb();

    const rows = await sql`
      INSERT INTO raw_submissions (
        user_id,
        original_text,
        input_method,
        processing_status,
        source_metadata
      )
      VALUES (
        ${userId},
        ${originalText},
        'manual',
        'pending',
        '{"origin":"personal-tracker-web"}'::jsonb
      )
      RETURNING id, submitted_at, processing_status
    `;

    const submission = rows[0];

    return NextResponse.json(
      {
        success: true,

        // Top-level fields expected by the dashboard.
        id: submission.id,
        submittedAt: submission.submitted_at,
        processingStatus: submission.processing_status,

        // Preserve the nested response for compatibility.
        submission: {
          id: submission.id,
          submittedAt: submission.submitted_at,
          processingStatus: submission.processing_status,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Submission save failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "The submission could not be saved. Please try again.",
      },
      { status: 500 }
    );
  }
}
