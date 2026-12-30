
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

export async function GET(
  _request: Request,
  context: RouteContext
) {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    const { id: rawId } = await context.params;

    if (!isUuid(rawId)) {
      return NextResponse.json(
        { success: false, message: "Invalid record ID." },
        { status: 400 }
      );
    }

    const id = rawId.toLowerCase();
    const userId = session.user.id;
    const sql = getDb();

    const record = await sql`
      SELECT id
      FROM health_records
      WHERE id = ${id}
        AND user_id = ${userId}
      LIMIT 1
    `;

    if (record.length === 0) {
      return NextResponse.json(
        { success: false, message: "Record not found." },
        { status: 404 }
      );
    }

    const links = await sql`
      SELECT
        links.id,
        links.source_record_id,
        links.related_record_id,
        links.relationship,
        links.created_at,
        source.title AS source_title,
        source.record_type AS source_record_type,
        related.title AS related_title,
        related.record_type AS related_record_type
      FROM record_links AS links
      INNER JOIN health_records AS source
        ON source.id = links.source_record_id
        AND source.user_id = links.user_id
      INNER JOIN health_records AS related
        ON related.id = links.related_record_id
        AND related.user_id = links.user_id
      WHERE links.user_id = ${userId}
        AND (
          links.source_record_id = ${id}
          OR links.related_record_id = ${id}
        )
      ORDER BY links.created_at DESC
    `;

    return NextResponse.json({
      success: true,
      links,
    });
  } catch (error) {
    console.error("Record link retrieval failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Record links could not be retrieved.",
      },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: RouteContext
) {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    const { id: rawId } = await context.params;

    if (!isUuid(rawId)) {
      return NextResponse.json(
        { success: false, message: "Invalid source record ID." },
        { status: 400 }
      );
    }

    const id = rawId.toLowerCase();

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request." },
        { status: 400 }
      );
    }

    if (
      !isObject(body) ||
      Object.keys(body).length !== 2 ||
      !("relatedRecordId" in body) ||
      !("relationship" in body)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid link request." },
        { status: 400 }
      );
    }

    if (
      typeof body.relatedRecordId !== "string" ||
      !isUuid(body.relatedRecordId)
    ) {
      return NextResponse.json(
        { success: false, message: "A valid related record ID is required." },
        { status: 400 }
      );
    }

    const relatedRecordId = body.relatedRecordId.toLowerCase();

    if (
      typeof body.relationship !== "string" ||
      body.relationship.trim().length === 0 ||
      body.relationship.trim().length > 100
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Relationship must contain between 1 and 100 characters.",
        },
        { status: 400 }
      );
    }

    if (id === relatedRecordId) {
      return NextResponse.json(
        { success: false, message: "A record cannot link to itself." },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();
    const relationship = body.relationship.trim();

    const rows = await sql`
      INSERT INTO record_links (
        user_id,
        source_record_id,
        related_record_id,
        relationship
      )
      SELECT
        ${userId},
        source_record.id,
        related_record.id,
        ${relationship}
      FROM health_records AS source_record
      INNER JOIN health_records AS related_record
        ON related_record.id = ${relatedRecordId}
        AND related_record.user_id = ${userId}
      WHERE source_record.id = ${id}
        AND source_record.user_id = ${userId}
      ON CONFLICT DO NOTHING
      RETURNING
        id,
        source_record_id,
        related_record_id,
        relationship,
        created_at
    `;

    if (rows.length === 0) {
      const existingRecords = await sql`
        SELECT id
        FROM health_records
        WHERE user_id = ${userId}
          AND id IN (${id}, ${relatedRecordId})
      `;

      if (existingRecords.length !== 2) {
        return NextResponse.json(
          {
            success: false,
            message: "One or both records were not found in your account.",
          },
          { status: 404 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          message: "This relationship already exists.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        link: rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Record link creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "The record link could not be created.",
      },
      { status: 500 }
    );
  }
}
