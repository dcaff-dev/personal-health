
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

function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: value,
    });

    return true;
  } catch {
    return false;
  }
}

function serializeJson(value: Record<string, JsonValue>): string {
  return JSON.stringify(value);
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

    await sql`
      INSERT INTO account_settings (user_id)
      VALUES (${userId})
      ON CONFLICT (user_id) DO NOTHING
    `;

    const rows = await sql`
      SELECT
        user_id,
        display_name,
        timezone,
        preferences,
        notification_settings,
        created_at,
        updated_at
      FROM account_settings
      WHERE user_id = ${userId}
      LIMIT 1
    `;

    if (rows.length === 0) {
      throw new Error("Account settings could not be initialized.");
    }

    return NextResponse.json({
      success: true,
      settings: rows[0],
    });
  } catch (error) {
    console.error("Account settings retrieval failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Account settings could not be retrieved.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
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
        { success: false, message: "Invalid settings update." },
        { status: 400 }
      );
    }

    const allowedFields = [
      "display_name",
      "timezone",
      "preferences",
      "notification_settings",
    ];

    const keys = Object.keys(body);

    if (
      keys.length === 0 ||
      keys.some((key) => !allowedFields.includes(key))
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "The settings update contains no valid fields or unknown fields.",
        },
        { status: 400 }
      );
    }

    if (
      "display_name" in body &&
      body.display_name !== null &&
      (
        typeof body.display_name !== "string" ||
        body.display_name.length > 100 ||
        body.display_name.trim().length === 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Display name must contain 1 to 100 characters, or be null.",
        },
        { status: 400 }
      );
    }

    if (
      "timezone" in body &&
      (
        typeof body.timezone !== "string" ||
        !isValidTimezone(body.timezone)
      )
    ) {
      return NextResponse.json(
        { success: false, message: "A valid timezone is required." },
        { status: 400 }
      );
    }

    if (
      "preferences" in body &&
      !isJsonObject(body.preferences)
    ) {
      return NextResponse.json(
        { success: false, message: "Preferences must be a valid JSON object." },
        { status: 400 }
      );
    }

    if (
      "notification_settings" in body &&
      !isJsonObject(body.notification_settings)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Notification settings must be a valid JSON object.",
        },
        { status: 400 }
      );
    }

    const preferencesJson =
      "preferences" in body
        ? serializeJson(body.preferences as Record<string, JsonValue>)
        : null;

    const notificationSettingsJson =
      "notification_settings" in body
        ? serializeJson(
            body.notification_settings as Record<string, JsonValue>
          )
        : null;

    if (
      (preferencesJson !== null && preferencesJson.length > 20000) ||
      (
        notificationSettingsJson !== null &&
        notificationSettingsJson.length > 20000
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Settings data is too large." },
        { status: 413 }
      );
    }

    const userId = session.user.id;
    const sql = getDb();

    await sql`
      INSERT INTO account_settings (user_id)
      VALUES (${userId})
      ON CONFLICT (user_id) DO NOTHING
    `;

    const rows = await sql`
      UPDATE account_settings
      SET
        display_name = CASE
          WHEN ${"display_name" in body}
          THEN ${body.display_name === null
            ? null
            : (body.display_name as string).trim()}
          ELSE display_name
        END,
        timezone = CASE
          WHEN ${"timezone" in body}
          THEN ${"timezone" in body ? body.timezone as string : null}
          ELSE timezone
        END,
        preferences = CASE
          WHEN ${"preferences" in body}
          THEN ${preferencesJson}::jsonb
          ELSE preferences
        END,
        notification_settings = CASE
          WHEN ${"notification_settings" in body}
          THEN ${notificationSettingsJson}::jsonb
          ELSE notification_settings
        END,
        updated_at = now()
      WHERE user_id = ${userId}
      RETURNING
        user_id,
        display_name,
        timezone,
        preferences,
        notification_settings,
        created_at,
        updated_at
    `;

    if (rows.length === 0) {
      throw new Error("Account settings could not be updated.");
    }

    return NextResponse.json({
      success: true,
      settings: rows[0],
    });
  } catch (error) {
    console.error("Account settings update failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Account settings could not be updated.",
      },
      { status: 500 }
    );
  }
}
