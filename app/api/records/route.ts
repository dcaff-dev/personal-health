
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import type {
  NewHealthRecord,
  RecordType,
  ValueStatus,
  JsonValue,
} from "@/lib/types";
import type { DateSource, RecordKind } from "@/lib/records/component-types";

const recordTypes: RecordType[] = [
  "activity", "sleep", "meal", "recovery", "performance",
  "measurement", "context", "hydration", "supplement",
];

const valueStatuses: ValueStatus[] = [
  "measured", "estimated", "reported", "unknown",
];

const recordKinds: RecordKind[] = ["event", "observation"];
const dateSources: DateSource[] = [
  "explicit", "relative", "inferred", "unknown",
];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) return true;

  if (typeof value === "number") return Number.isFinite(value);

  if (Array.isArray(value)) return value.every(isJsonValue);

  if (isObject(value)) return Object.values(value).every(isJsonValue);

  return false;
}

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isValidRecord(body: unknown): body is NewHealthRecord {
  if (!isObject(body)) return false;

  const allowed = [
    "record_type", "record_kind", "date_source", "source_excerpt",
    "title", "occurred_at", "ended_at", "timezone", "numeric_value",
    "numeric_unit", "numeric_lower_bound", "numeric_upper_bound",
    "value_status", "confidence", "source", "payload", "raw_submission_id",
  ];

  if (Object.keys(body).some((key) => !allowed.includes(key))) return false;

  if (
    typeof body.record_type !== "string" ||
    !recordTypes.includes(body.record_type as RecordType)
  ) return false;

  if (
    typeof body.occurred_at !== "string" ||
    Number.isNaN(Date.parse(body.occurred_at))
  ) return false;

  if (
    body.record_kind !== undefined &&
    !recordKinds.includes(body.record_kind as RecordKind)
  ) return false;

  if (
    body.date_source !== undefined &&
    !dateSources.includes(body.date_source as DateSource)
  ) return false;

  if (
    body.title !== undefined &&
    body.title !== null &&
    (typeof body.title !== "string" || body.title.length > 500)
  ) return false;

  if (
    body.source_excerpt !== undefined &&
    body.source_excerpt !== null &&
    (typeof body.source_excerpt !== "string" || body.source_excerpt.length > 10000)
  ) return false;

  if (
    body.ended_at !== undefined &&
    body.ended_at !== null &&
    (
      typeof body.ended_at !== "string" ||
      Number.isNaN(Date.parse(body.ended_at))
    )
  ) return false;

  if (
    body.timezone !== undefined &&
    body.timezone !== null &&
    (typeof body.timezone !== "string" || !isTimezone(body.timezone))
  ) return false;

  for (const key of [
    "numeric_value",
    "numeric_lower_bound",
    "numeric_upper_bound",
    "confidence",
  ]) {
    const value = body[key];

    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "number" || !Number.isFinite(value))
    ) return false;
  }

  if (
    typeof body.confidence === "number" &&
    (body.confidence < 0 || body.confidence > 1)
  ) return false;

  if (
    body.numeric_unit !== undefined &&
    body.numeric_unit !== null &&
    (typeof body.numeric_unit !== "string" || body.numeric_unit.length > 50)
  ) return false;

  if (
    body.value_status !== undefined &&
    !valueStatuses.includes(body.value_status as ValueStatus)
  ) return false;

  // Clients cannot assign trusted AI/system provenance.
  if (
    body.source !== undefined &&
    body.source !== "manual" &&
    body.source !== "import"
  ) return false;

  if (
    body.payload !== undefined &&
    (!isObject(body.payload) || !isJsonValue(body.payload))
  ) return false;

  if (
    body.raw_submission_id !== undefined &&
    body.raw_submission_id !== null &&
    !isUuid(body.raw_submission_id)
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

export async function GET() {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 },
      );
    }

    const sql = getDb();

    const records = await sql`
      SELECT
        id,
        record_type,
        record_kind,
        date_source,
        source_excerpt,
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
      WHERE user_id = ${session.user.id}
        AND status = 'active'
      ORDER BY occurred_at DESC
      LIMIT 200
    `;

    return NextResponse.json({ success: true, records });
  } catch (error) {
    console.error("Health record retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Records could not be retrieved." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { data: session } = await auth.getSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 },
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

    if (!isValidRecord(body)) {
      return NextResponse.json(
        { success: false, message: "The record contains invalid or missing fields." },
        { status: 400 },
      );
    }

    const userId = session.user.id;
    const sql = getDb();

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
          { status: 404 },
        );
      }
    }

    const rows = await sql`
      INSERT INTO health_records (
        user_id,
        record_type,
        record_kind,
        date_source,
        source_excerpt,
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
        ${body.record_kind ?? "event"},
        ${body.date_source ?? "unknown"},
        ${body.source_excerpt ?? null},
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
      RETURNING *
    `;

    return NextResponse.json(
      { success: true, record: rows[0] },
      { status: 201 },
    );
  } catch (error) {
    console.error("Health record creation failed:", error);

    return NextResponse.json(
      { success: false, message: "The record could not be created." },
      { status: 500 },
    );
  }
}
