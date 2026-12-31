
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import type {
  JsonValue,
  RecordType,
  ValueStatus,
} from "@/lib/types";
import type {
  DateSource,
  RecordKind,
} from "@/lib/records/component-types";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

const editableFields = [
  "record_type",
  "record_kind",
  "date_source",
  "source_excerpt",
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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isNullableNumber(value: unknown): boolean {
  return value === null ||
    (typeof value === "number" && Number.isFinite(value));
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

function isJsonObject(value: unknown): value is Record<string, JsonValue> {
  return isObject(value) && Object.values(value).every(isJsonValue);
}

function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isValidPatch(body: unknown): body is Record<string, unknown> {
  if (!isObject(body)) return false;

  const keys = Object.keys(body);

  if (
    keys.length === 0 ||
    keys.some((key) => !editableFields.includes(key))
  ) return false;

  if (
    "record_type" in body &&
    (
      typeof body.record_type !== "string" ||
      !recordTypes.includes(body.record_type as RecordType)
    )
  ) return false;

  if (
    "record_kind" in body &&
    !recordKinds.includes(body.record_kind as RecordKind)
  ) return false;

  if (
    "date_source" in body &&
    !dateSources.includes(body.date_source as DateSource)
  ) return false;

  if (
    "title" in body &&
    (
      !isNullableString(body.title) ||
      (typeof body.title === "string" && body.title.length > 500)
    )
  ) return false;

  if (
    "source_excerpt" in body &&
    (
      !isNullableString(body.source_excerpt) ||
      (typeof body.source_excerpt === "string" && body.source_excerpt.length > 10000)
    )
  ) return false;

  if (
    "occurred_at" in body &&
    (
      typeof body.occurred_at !== "string" ||
      Number.isNaN(Date.parse(body.occurred_at))
    )
  ) return false;

  if (
    "ended_at" in body &&
    (
      !isNullableString(body.ended_at) ||
      (
        typeof body.ended_at === "string" &&
        Number.isNaN(Date.parse(body.ended_at))
      )
    )
  ) return false;

  if (
    "timezone" in body &&
    (
      !isNullableString(body.timezone) ||
      (
        typeof body.timezone === "string" &&
        !isValidTimezone(body.timezone)
      )
    )
  ) return false;

  for (const key of [
    "numeric_value",
    "numeric_lower_bound",
    "numeric_upper_bound",
    "confidence",
  ]) {
    if (key in body && !isNullableNumber(body[key])) return false;
  }

  if (
    typeof body.confidence === "number" &&
    (body.confidence < 0 || body.confidence > 1)
  ) return false;

  if (
    "numeric_unit" in body &&
    (
      !isNullableString(body.numeric_unit) ||
      (typeof body.numeric_unit === "string" && body.numeric_unit.length > 50)
    )
  ) return false;

  if (
    "value_status" in body &&
    (
      typeof body.value_status !== "string" ||
      !valueStatuses.includes(body.value_status as ValueStatus)
    )
  ) return false;

  if (
    "source" in body &&
    body.source !== "manual" &&
    body.source !== "import"
  ) return false;

  if ("payload" in body && !isJsonObject(body.payload)) return false;

  if (
    "raw_submission_id" in body &&
    body.raw_submission_id !== null &&
    (
      typeof body.raw_submission_id !== "string" ||
      !isUuid(body.raw_submission_id)
    )
  ) return false;

  return true;
}

function validRecordValues(record: Record<string, unknown>): boolean {
  if (
    typeof record.occurred_at !== "string" ||
    Number.isNaN(Date.parse(record.occurred_at))
  ) return false;

  if (
    typeof record.ended_at === "string" &&
    (
      Number.isNaN(Date.parse(record.ended_at)) ||
      Date.parse(record.ended_at) < Date.parse(record.occurred_at)
    )
  ) return false;

  if (
    typeof record.numeric_lower_bound === "number" &&
    typeof record.numeric_upper_bound === "number" &&
    record.numeric_lower_bound > record.numeric_upper_bound
  ) return false;

  return true;
}

const recordColumns = `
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
`;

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
        { success: false, message: "Invalid record ID." },
        { status: 400 },
      );
    }

    const sql = getDb();
    const userId = session.user.id;

    const [records, revisions, components, links] = await Promise.all([
      sql`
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
        WHERE id = ${id}
          AND user_id = ${userId}
        LIMIT 1
      `,
      sql`
        SELECT
          id,
          record_id,
          previous_record,
          new_record,
          change_reason,
          changed_by,
          created_at
        FROM record_revisions
        WHERE record_id = ${id}
          AND user_id = ${userId}
        ORDER BY created_at DESC
      `,
      sql`
        SELECT
          id,
          record_id,
          parent_component_id,
          component_type,
          name,
          position,
          data,
          source_excerpt,
          value_status,
          confidence,
          created_at,
          updated_at
        FROM record_components
        WHERE record_id = ${id}
          AND user_id = ${userId}
        ORDER BY position ASC, created_at ASC
      `,
      sql`
        SELECT
          id,
          source_record_id,
          related_record_id,
          relationship,
          created_at
        FROM record_links
        WHERE user_id = ${userId}
          AND (
            source_record_id = ${id}
            OR related_record_id = ${id}
          )
        ORDER BY created_at DESC
      `,
    ]);

    if (records.length === 0) {
      return NextResponse.json(
        { success: false, message: "Record not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      record: records[0],
      revisions,
      components:
        records[0].record_kind === "event" ? components : [],
      links,
    });
  } catch (error) {
    console.error("Record retrieval failed:", error);

    return NextResponse.json(
      { success: false, message: "Record could not be retrieved." },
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
        { success: false, message: "Invalid record ID." },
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

    if (!isObject(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid update request." },
        { status: 400 },
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    if ("action" in body) {
      if (
        Object.keys(body).length !== 1 ||
        (body.action !== "archive" && body.action !== "void")
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid record action." },
          { status: 400 },
        );
      }

      const nextStatus = body.action === "archive" ? "archived" : "voided";
      const reason = body.action === "archive"
        ? "Record archived by account owner"
        : "Record voided by account owner";

      const rows = await sql`
        WITH current_record AS (
          SELECT *
          FROM health_records
          WHERE id = ${id}
            AND user_id = ${userId}
            AND status = 'active'
          FOR UPDATE
        ),
        updated_record AS (
          UPDATE health_records AS record
          SET
            status = ${nextStatus},
            updated_at = now()
          FROM current_record
          WHERE record.id = current_record.id
            AND record.user_id = ${userId}
          RETURNING record.*
        ),
        saved_revision AS (
          INSERT INTO record_revisions (
            user_id,
            record_id,
            previous_record,
            new_record,
            change_reason,
            changed_by
          )
          SELECT
            current_record.user_id,
            current_record.id,
            to_jsonb(current_record) - 'user_id',
            to_jsonb(updated_record) - 'user_id',
            ${reason},
            'user'
          FROM current_record
          INNER JOIN updated_record
            ON updated_record.id = current_record.id
          RETURNING id
        )
        SELECT
          updated_record.id,
          updated_record.status,
          updated_record.updated_at,
          saved_revision.id AS revision_id
        FROM updated_record
        CROSS JOIN saved_revision
      `;

      if (rows.length === 0) {
        return NextResponse.json(
          { success: false, message: "Active record not found." },
          { status: 404 },
        );
      }

      return NextResponse.json({
        success: true,
        record: rows[0],
        message: `Record ${body.action === "archive" ? "archived" : "voided"} successfully.`,
      });
    }

    if (!isValidPatch(body)) {
      return NextResponse.json(
        { success: false, message: "The update contains invalid or unsupported fields." },
        { status: 400 },
      );
    }

    const currentRows = await sql`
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
      WHERE id = ${id}
        AND user_id = ${userId}
        AND status = 'active'
      LIMIT 1
    `;

    if (currentRows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Active record not found." },
        { status: 404 },
      );
    }

    const current = currentRows[0] as Record<string, unknown>;
    const updated = { ...current, ...body };

    if (!validRecordValues(updated)) {
      return NextResponse.json(
        { success: false, message: "The updated dates or numeric bounds are inconsistent." },
        { status: 400 },
      );
    }

    // If an event becomes an observation, refuse to orphan its components.
    if (updated.record_kind === "observation") {
      const existingComponents = await sql`
        SELECT id
        FROM record_components
        WHERE record_id = ${id}
          AND user_id = ${userId}
        LIMIT 1
      `;

      if (existingComponents.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Remove or reclassify this record's components before changing it to an observation.",
          },
          { status: 409 },
        );
      }
    }

    if (
      "raw_submission_id" in body &&
      typeof body.raw_submission_id === "string"
    ) {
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

    const expectedUpdatedAt = current.updated_at;

    const rows = await sql`
      WITH current_record AS (
        SELECT *
        FROM health_records
        WHERE id = ${id}
          AND user_id = ${userId}
          AND status = 'active'
          AND updated_at = ${expectedUpdatedAt}
        FOR UPDATE
      ),
      updated_record AS (
        UPDATE health_records AS record
        SET
          record_type = ${updated.record_type},
          record_kind = ${updated.record_kind},
          date_source = ${updated.date_source},
          source_excerpt = ${updated.source_excerpt},
          title = ${updated.title},
          occurred_at = ${updated.occurred_at},
          ended_at = ${updated.ended_at},
          timezone = ${updated.timezone},
          numeric_value = ${updated.numeric_value},
          numeric_unit = ${updated.numeric_unit},
          numeric_lower_bound = ${updated.numeric_lower_bound},
          numeric_upper_bound = ${updated.numeric_upper_bound},
          value_status = ${updated.value_status},
          confidence = ${updated.confidence},
          source = ${updated.source},
          payload = ${JSON.stringify(updated.payload)}::jsonb,
          raw_submission_id = ${updated.raw_submission_id},
          updated_at = now()
        FROM current_record
        WHERE record.id = current_record.id
          AND record.user_id = ${userId}
        RETURNING record.*
      ),
      saved_revision AS (
        INSERT INTO record_revisions (
          user_id,
          record_id,
          previous_record,
          new_record,
          change_reason,
          changed_by
        )
        SELECT
          current_record.user_id,
          current_record.id,
          to_jsonb(current_record) - 'user_id',
          to_jsonb(updated_record) - 'user_id',
          'Record updated by account owner',
          'user'
        FROM current_record
        INNER JOIN updated_record
          ON updated_record.id = current_record.id
        RETURNING id
      )
      SELECT
        updated_record.id,
        updated_record.record_type,
        updated_record.record_kind,
        updated_record.date_source,
        updated_record.source_excerpt,
        updated_record.title,
        updated_record.occurred_at,
        updated_record.ended_at,
        updated_record.timezone,
        updated_record.numeric_value,
        updated_record.numeric_unit,
        updated_record.numeric_lower_bound,
        updated_record.numeric_upper_bound,
        updated_record.value_status,
        updated_record.confidence,
        updated_record.source,
        updated_record.payload,
        updated_record.raw_submission_id,
        updated_record.status,
        updated_record.created_at,
        updated_record.updated_at,
        saved_revision.id AS revision_id
      FROM updated_record
      CROSS JOIN saved_revision
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "The record changed during this update or is no longer active. Retrieve it again before retrying.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      record: rows[0],
      message: "Record updated and previous version preserved.",
    });
  } catch (error) {
    console.error("Record update failed:", error);

    return NextResponse.json(
      { success: false, message: "The record could not be updated." },
      { status: 500 },
    );
  }
}
