
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import type {
  NewHealthRecord,
  RecordType,
  ValueStatus,
} from "@/lib/types";

const recordTypes: RecordType[] = [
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

const valueStatuses: ValueStatus[] = [
  "measured",
  "estimated",
  "reported",
  "unknown",
];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isNullableNumber(value: unknown): boolean {
  return value === null ||
    (typeof value === "number" && Number.isFinite(value));
}

function isJsonValue(value: unknown): boolean {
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

function isJsonObject(value: unknown): boolean {
  return isObject(value) && Object.values(value).every(isJsonValue);
}

function isValidRecord(body: unknown): body is NewHealthRecord {
  if (!isObject(body)) return false;

  const allowedFields = [
    "record_type",
    "title",
    "occurred_at",
    "ended_at",
    "timezone",
    "numeric_value",
    "numeric_unit",
    "numeric_lower_bound",
    "numeric_upper_bound",
    "value_status",
    "confidence",
    "source",
    "payload",
    "raw_submission_id",
  ];

  if (Object.keys(body).some((key) => !allowedFields.includes(key))) {
    return false;
  }

  if (
    typeof body.record_type !== "string" ||
    !recordTypes.includes(body.record_type as RecordType)
  ) return false;

  if (
    typeof body.occurred_at !== "string" ||
    Number.isNaN(Date.parse(body.occurred_at))
  ) return false;

  if (
    body.title !== undefined &&
    (
      !isNullableString(body.title) ||
      (typeof body.title === "string" && body.title.length > 500)
    )
  ) return false;

  if (
    body.ended_at !== undefined &&
    !isNullableString(body.ended_at)
  ) return false;

  if (
    body.timezone !== undefined &&
    (
      !isNullableString(body.timezone) ||
      (typeof body.timezone === "string" && !isValidTimezone(body.timezone))
    )
  ) return false;

  if (
    body.numeric_value !== undefined &&
    !isNullableNumber(body.numeric_value)
  ) return false;

  if (
    body.numeric_lower_bound !== undefined &&
    !isNullableNumber(body.numeric_lower_bound)
  ) return false;

  if (
    body.numeric_upper_bound !== undefined &&
    !isNullableNumber(body.numeric_upper_bound)
  ) return false;

  if (
    body.numeric_unit !== undefined &&
    (
      !isNullableString(body.numeric_unit) ||
      (typeof body.numeric_unit === "string" && body.numeric_unit.length > 50)
    )
  ) return false;

  if (
    body.confidence !== undefined &&
    (
      !isNullableNumber(body.confidence) ||
      (
        typeof body.confidence === "number" &&
        (body.confidence < 0 || body.confidence > 1)
      )
    )
  ) return false;

  if (
    body.value_status !== undefined &&
    !valueStatuses.includes(body.value_status as ValueStatus)
  ) return false;

  // Client-created records are manual or imported.
  // AI and system records must be created by trusted server-side code.
  if (
    body.source !== undefined &&
    body.source !== "manual" &&
    body.source !== "import"
  ) return false;

  if (
    body.payload !== undefined &&
    !isJsonObject(body.payload)
  ) return false;

  if (
    body.raw_submission_id !== undefined &&
    body.raw_submission_id !== null &&
    (
      typeof body.raw_submission_id !== "string" ||
      !isUuid(body.raw_submission_id)
    )
  ) return false;

  if (
    typeof body.ended_at === "string" &&
    Date.parse(body.ended_at) < Date.parse(body.occurred_at)
  ) return false;

  if (
    typeof body.numeric_lower_bound === "number" &&
    typeof body.numeric_upper_bound === "number" &&
    body.numeric_lower_bound > body.numeric_upper_bound
  ) return false;

  return true;
}

function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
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
        record_type,
        title,
        occurred_at,
        ended_at,
        timezone,
        numeric_value,
        numeric_unit,
        numeric_lower_bound,
        numeric_upper_bound,
        value_status,
        confidence,
        source,
        payload,
        raw_submission_id,
        status,
        created_at,
        updated_at
      FROM health_records
      WHERE user_id = ${userId}
        AND status = 'active'
      ORDER BY occurred_at DESC
      LIMIT 200
    `;

    return NextResponse.json({
      success: true,
      records: rows,
    });
  } catch (error) {
    console.error("Health record retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Records could not be retrieved." },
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

    if (!isValidRecord(body)) {
      return NextResponse.json(
        { success: false, message: "The record contains invalid or missing fields." },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    // Verify that any linked raw submission belongs to this account.
    if (body.raw_submission_id) {
      const submission = await sql`
        SELECT id
        FROM raw_submissions
        WHERE id = ${body.raw_submission_id}
          AND user_id = ${userId}
        LIMIT 1
      `;

      if (submission.length === 0) {
        return NextResponse.json(
          { success: false, message: "The linked submission was not found in your account." },
          { status: 404 }
        );
      }
    }

    const rows = await sql`
      INSERT INTO health_records (
        user_id,
        record_type,
        title,
        occurred_at,
        ended_at,
        timezone,
        numeric_value,
        numeric_unit,
        numeric_lower_bound,
        numeric_upper_bound,
        value_status,
        confidence,
        source,
        payload,
        raw_submission_id,
        status
      )
      VALUES (
        ${userId},
        ${body.record_type},
        ${body.title ?? null},
        ${body.occurred_at},
        ${body.ended_at ?? null},
        ${body.timezone ?? "America/New_York"},
        ${body.numeric_value ?? null},
        ${body.numeric_unit ?? null},
        ${body.numeric_lower_bound ?? null},
        ${body.numeric_upper_bound ?? null},
        ${body.value_status ?? "reported"},
        ${body.confidence ?? null},
        ${body.source ?? "manual"},
        ${JSON.stringify(body.payload ?? {})}::jsonb,
        ${body.raw_submission_id ?? null},
        'active'
      )
      RETURNING
        id,
        record_type,
        title,
        occurred_at,
        ended_at,
        timezone,
        numeric_value,
        numeric_unit,
        numeric_lower_bound,
        numeric_upper_bound,
        value_status,
        confidence,
        source,
        payload,
        raw_submission_id,
        status,
        created_at,
        updated_at
    `;

    return NextResponse.json(
      { success: true, record: rows[0] },
      { status: 201 }
    );
  } catch (error) {
    console.error("Health record creation failed:", error);

    return NextResponse.json(
      { success: false, message: "The record could not be created." },
      { status: 500 }
    );
  }
}
