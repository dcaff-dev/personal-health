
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

const goalStatuses = [
  "active",
  "completed",
  "paused",
  "archived",
] as const;

const editableFields = [
  "title",
  "description",
  "goal_category",
  "goal_horizon",
  "target",
  "starts_at",
  "ends_at",
  "status",
];

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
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

function isValidPatch(body: unknown): body is Record<string, unknown> {
  if (!isObject(body)) return false;

  const keys = Object.keys(body);

  if (
    keys.length === 0 ||
    keys.some((key) => !editableFields.includes(key))
  ) return false;

  if (
    "title" in body &&
    (
      typeof body.title !== "string" ||
      body.title.trim().length === 0 ||
      body.title.trim().length > 200
    )
  ) return false;

  if (
    "description" in body &&
    (
      !isNullableString(body.description) ||
      (
        typeof body.description === "string" &&
        body.description.length > 2000
      )
    )
  ) return false;

  if (
    "goal_category" in body &&
    (
      !isNullableString(body.goal_category) ||
      (
        typeof body.goal_category === "string" &&
        body.goal_category.length > 100
      )
    )
  ) return false;

  if (
    "goal_horizon" in body &&
    (
      typeof body.goal_horizon !== "string" ||
      !goalHorizons.includes(body.goal_horizon as typeof goalHorizons[number])
    )
  ) return false;

  if (
    "target" in body &&
    !isJsonObject(body.target)
  ) return false;

  if (
    "starts_at" in body &&
    !isNullableString(body.starts_at)
  ) return false;

  if (
    "ends_at" in body &&
    !isNullableString(body.ends_at)
  ) return false;

  if (
    "status" in body &&
    (
      typeof body.status !== "string" ||
      !goalStatuses.includes(body.status as typeof goalStatuses[number])
    )
  ) return false;

  return true;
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
        { success: false, message: "Invalid goal ID." },
        { status: 400 }
      );
    }

    const id = rawId.toLowerCase();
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
      WHERE id = ${id}
        AND user_id = ${userId}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Goal not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      goal: rows[0],
    });
  } catch (error) {
    console.error("Goal retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Goal could not be retrieved." },
      { status: 500 }
    );
  }
}

export async function PATCH(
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
        { success: false, message: "Invalid goal ID." },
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

    if (!isValidPatch(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid goal update." },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    const currentRows = await sql`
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
      WHERE id = ${id}
        AND user_id = ${userId}
      LIMIT 1
    `;

    if (currentRows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Goal not found." },
        { status: 404 }
      );
    }

    const current = currentRows[0] as Record<string, unknown>;
    const updated = { ...current, ...body };

    if (!validDates(updated.starts_at, updated.ends_at)) {
      return NextResponse.json(
        { success: false, message: "Goal dates are inconsistent." },
        { status: 400 }
      );
    }

    const target = updated.target ?? {};
    const serializedTarget = JSON.stringify(target);

    if (serializedTarget.length > 20000) {
      return NextResponse.json(
        { success: false, message: "Goal target data is too large." },
        { status: 413 }
      );
    }

    const expectedUpdatedAt = current.updated_at;

    const rows = await sql`
      UPDATE goals
      SET
        title = ${typeof updated.title === "string"
          ? updated.title.trim()
          : updated.title},
        description = ${updated.description},
        goal_category = ${updated.goal_category},
        goal_horizon = ${updated.goal_horizon},
        target = ${serializedTarget}::jsonb,
        starts_at = ${updated.starts_at},
        ends_at = ${updated.ends_at},
        status = ${updated.status},
        updated_at = now()
      WHERE id = ${id}
        AND user_id = ${userId}
        AND updated_at = ${expectedUpdatedAt}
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

    if (rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "The goal changed during this update. Retrieve it again before retrying.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      goal: rows[0],
    });
  } catch (error) {
    console.error("Goal update failed:", error);

    return NextResponse.json(
      { success: false, message: "Goal could not be updated." },
      { status: 500 }
    );
  }
}
