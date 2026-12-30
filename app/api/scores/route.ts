
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import type { JsonValue } from "@/lib/types";

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }

  if (isObject(value)) {
    return Object.values(value).every(isJsonValue);
  }

  return false;
}

function isJsonObject(value: unknown): value is Record<string, JsonValue> {
  return isObject(value) && Object.values(value).every(isJsonValue);
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function isValidSnapshot(
  body: unknown
): body is Record<string, unknown> & {
  score_date: string;
  score_category: string;
  score: number;
  algorithm_version: string;
  context?: Record<string, JsonValue>;
  data_confidence?: number | null;
} {
  if (!isObject(body)) return false;

  const allowedFields = [
    "score_date",
    "score_category",
    "score",
    "algorithm_version",
    "context",
    "data_confidence",
  ];

  if (
    Object.keys(body).some((key) => !allowedFields.includes(key))
  ) {
    return false;
  }

  if (
    !isValidDate(body.score_date) ||
    typeof body.score_category !== "string" ||
    body.score_category.trim().length === 0 ||
    body.score_category.trim().length > 100 ||
    typeof body.score !== "number" ||
    !Number.isFinite(body.score) ||
    typeof body.algorithm_version !== "string" ||
    body.algorithm_version.trim().length === 0 ||
    body.algorithm_version.trim().length > 100
  ) {
    return false;
  }

  if (
    body.context !== undefined &&
    !isJsonObject(body.context)
  ) {
    return false;
  }

  if (
    body.data_confidence !== undefined &&
    body.data_confidence !== null &&
    (
      typeof body.data_confidence !== "number" ||
      !Number.isFinite(body.data_confidence) ||
      body.data_confidence < 0 ||
      body.data_confidence > 1
    )
  ) {
    return false;
  }

  return true;
}

export async function GET() {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    const rows = await sql`
      SELECT
        id,
        score_date,
        score_category,
        score,
        algorithm_version,
        context,
        data_confidence,
        created_at
      FROM score_snapshots
      WHERE user_id = ${userId}
      ORDER BY score_date DESC, created_at DESC
      LIMIT 500
    `;

    return NextResponse.json({
      success: true,
      snapshots: rows,
    });
  } catch (error) {
    console.error("Score snapshot retrieval failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Score snapshots could not be retrieved.",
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
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request." },
        { status: 400 }
      );
    }

    if (!isValidSnapshot(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "The score snapshot contains invalid or missing fields.",
        },
        { status: 400 }
      );
    }

    const context = body.context ?? {};
    const serializedContext = JSON.stringify(context);

    if (serializedContext.length > 20000) {
      return NextResponse.json(
        { success: false, message: "Score context data is too large." },
        { status: 413 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    const rows = await sql`
      INSERT INTO score_snapshots (
        user_id,
        score_date,
        score_category,
        score,
        algorithm_version,
        context,
        data_confidence
      )
      VALUES (
        ${userId},
        ${body.score_date},
        ${body.score_category.trim()},
        ${body.score},
        ${body.algorithm_version.trim()},
        ${serializedContext}::jsonb,
        ${body.data_confidence ?? null}
      )
      RETURNING
        id,
        score_date,
        score_category,
        score,
        algorithm_version,
        context,
        data_confidence,
        created_at
    `;

    return NextResponse.json(
      {
        success: true,
        snapshot: rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Score snapshot creation failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "The score snapshot could not be created.",
      },
      { status: 500 }
    );
  }
}
