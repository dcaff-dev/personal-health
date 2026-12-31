
import type {
  DateSource,
  RecordKind,
} from "@/lib/records/component-types";

export type {
  DateSource,
  RecordKind,
  RecordComponentType,
  RecordComponent,
  NewRecordComponent,
} from "@/lib/records/component-types";

export type RecordType =
  | "activity"
  | "sleep"
  | "meal"
  | "recovery"
  | "performance"
  | "measurement"
  | "context"
  | "hydration"
  | "supplement";

export type ValueStatus =
  | "measured"
  | "estimated"
  | "reported"
  | "unknown";

export type RecordSource =
  | "manual"
  | "import"
  | "ai"
  | "system";

export type RecordStatus =
  | "active"
  | "archived"
  | "voided";

export type SubmissionStatus =
  | "pending"
  | "processing"
  | "processed"
  | "needs_review"
  | "failed";

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface RawSubmission {
  id: string;
  original_text: string | null;
  input_method: "manual" | "import" | "screenshot" | "other";
  submitted_at: string;
  processing_status: SubmissionStatus;
  processing_error: string | null;
  source_metadata: Record<string, JsonValue>;
  created_at: string;
}

export interface HealthRecord {
  id: string;
  record_type: RecordType;
  record_kind: RecordKind;
  date_source: DateSource;
  source_excerpt: string | null;
  title: string | null;
  occurred_at: string;
  ended_at: string | null;
  timezone: string | null;
  numeric_value: number | null;
  numeric_unit: string | null;
  numeric_lower_bound: number | null;
  numeric_upper_bound: number | null;
  value_status: ValueStatus;
  confidence: number | null;
  source: RecordSource;
  payload: Record<string, JsonValue>;
  raw_submission_id: string | null;
  status: RecordStatus;
  created_at: string;
  updated_at: string;
}

export interface NewHealthRecord {
  record_type: RecordType;
  record_kind?: RecordKind;
  date_source?: DateSource;
  source_excerpt?: string | null;
  title?: string | null;
  occurred_at: string;
  ended_at?: string | null;
  timezone?: string | null;
  numeric_value?: number | null;
  numeric_unit?: string | null;
  numeric_lower_bound?: number | null;
  numeric_upper_bound?: number | null;
  value_status?: ValueStatus;
  confidence?: number | null;
  source?: RecordSource;
  payload?: Record<string, JsonValue>;
  raw_submission_id?: string | null;
}

export interface RecordRevision {
  id: string;
  record_id: string;
  previous_record: Record<string, JsonValue>;
  new_record: Record<string, JsonValue>;
  change_reason: string | null;
  changed_by: "user" | "system" | "ai";
  created_at: string;
}

export interface RecordLink {
  id: string;
  source_record_id: string;
  related_record_id: string;
  relationship: string;
  created_at: string;
}

export interface Goal {
  id: string;
  title: string;
  description: string | null;
  goal_category: string | null;
  goal_horizon: "long_term" | "medium_term" | "short_term" | "lifestyle";
  target: Record<string, JsonValue>;
  starts_at: string | null;
  ends_at: string | null;
  status: "active" | "completed" | "paused" | "archived";
  created_at: string;
  updated_at: string;
}

export interface ScoreSnapshot {
  id: string;
  score_date: string;
  score_category: string;
  score: number;
  algorithm_version: string;
  context: Record<string, JsonValue>;
  data_confidence: number | null;
  created_at: string;
}
