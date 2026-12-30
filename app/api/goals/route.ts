
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import type { JsonValue } from "@/lib/types";

const goalHorizons = [
  "long_term",
  "medium_term",
  "short_term",
  "lifestyle",
] as const;

const allowedFields = [
  "title",
  "description",
  "goal_category",
  "goal_horizon",
  "target",
  "starts_at",
  "ends_at",
];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function validDates(
  startsAt: unknown,
  endsAt: unknown
): boolean {
  if (
    typeof startsAt === "string" &&
    Number.isNaN(Date.parse(startsAt))
  ) return false;

  if (
    typeof endsAt === "string" &&
    Number.isNaN(Date.parse(endsAt))
  ) return false;

  if (
    typeof startsAt === "string" &&
    typeof endsAt === "string" &&
    Date.parse(endsAt) < Date.parse(startsAt)
  ) return false;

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
        title,
        description,
        goal_category,
        goal_horizon,
        target,
        starts_at,
        ends_at,
        status,
        created_at,
        updated_at
      FROM goals
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
      LIMIT 200
    `;

    return NextResponse.json({
      success: true,
      goals: rows,
    });
  } catch (error) {
    console.error("Goal retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Goals could not be retrieved." },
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

    if (!isObject(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid goal request." },
        { status: 400 }
      );
    }

    if (Object.keys(body).some((key) => !allowedFields.includes(key))) {
      return NextResponse.json(
        {
          success: false,
          message: "The request contains unsupported fields.",
        },
        { status: 400 }
      );
    }

    if (
      typeof body.title !== "string" ||
      body.title.trim().length === 0 ||
      body.title.trim().length > 200
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "A title of 1 to 200 characters is required.",
        },
        { status: 400 }
      );
    }

    if (
      typeof body.goal_horizon !== "string" ||
      !goalHorizons.includes(
        body.goal_horizon as typeof goalHorizons[number]
      )
    ) {
      return NextResponse.json(
        { success: false, message: "A valid goal horizon is required." },
        { status: 400 }
      );
    }

    if (
      body.description !== undefined &&
      (
        !isNullableString(body.description) ||
        (
          typeof body.description === "string" &&
          body.description.length > 2000
        )
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Description must be text or null, up to 2,000 characters.",
        },
        { status: 400 }
      );
    }

    if (
      body.goal_category !== undefined &&
      (
        !isNullableString(body.goal_category) ||
        (
          typeof body.goal_category === "string" &&
          body.goal_category.length > 100
        )
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Goal category must be text or null, up to 100 characters.",
        },
        { status: 400 }
      );
    }

    if (
      body.target !== undefined &&
      !isJsonObject(body.target)
    ) {
      return NextResponse.json(
        { success: false, message: "Target must be a valid JSON object." },
        { status: 400 }
      );
    }

    const startsAt = body.starts_at === undefined
      ? null
      : body.starts_at;

    const endsAt = body.ends_at === undefined
      ? null
      : body.ends_at;

    if (
      !isNullableString(startsAt) ||
      !isNullableString(endsAt) ||
      !validDates(startsAt, endsAt)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Goal dates are invalid or inconsistent.",
        },
        { status: 400 }
      );
    }

    const target = body.target ?? {};
    const serializedTarget = JSON.stringify(target);

    if (serializedTarget.length > 20000) {
      return NextResponse.json(
        { success: false, message: "Goal target data is too large." },
        { status: 413 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    const rows = await sql`
      INSERT INTO goals (
        user_id,
        title,
        description,
        goal_category,
        goal_horizon,
        target,
        starts_at,
        ends_at,
        status
      )
      VALUES (
        ${userId},
        ${body.title.trim()},
        ${body.description ?? null},
        ${body.goal_category ?? null},
        ${body.goal_horizon},
        ${serializedTarget}::jsonb,
        ${startsAt},
        ${endsAt},
        'active'
      )
      RETURNING
        id,
        title,
        description,
        goal_category,
        goal_horizon,
        target,
        starts_at,
        ends_at,
        status,
        created_at,
        updated_at
    `;

    return NextResponse.json(
      {
        success: true,
        goal: rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Goal creation failed:", error);

    return NextResponse.json(
      { success: false, message: "The goal could not be created." },
      { status: 500 }
    );
  }
}
