import type { JsonValue, ValueStatus } from "@/lib/types";

export type RecordKind = "event" | "observation";

export type DateSource =
  | "explicit"
  | "relative"
  | "inferred"
  | "unknown";

export type RecordComponentType =
  | "exercise"
  | "set"
  | "interval"
  | "measurement"
  | "ingredient"
  | "item"
  | "phase"
  | "note"
  | "other";

export interface RecordComponent {
  id: string;
  user_id: string;
  record_id: string;
  parent_component_id: string | null;
  component_type: RecordComponentType;
  name: string | null;
  position: number;
  data: Record<string, JsonValue>;
  source_excerpt: string | null;
  value_status: ValueStatus;
  confidence: number | null;
  created_at: string;
  updated_at: string;
}

export interface NewRecordComponent {
  parent_component_id?: string | null;
  component_type: RecordComponentType;
  name?: string | null;
  position?: number;
  data?: Record<string, JsonValue>;
  source_excerpt?: string | null;
  value_status?: ValueStatus;
  confidence?: number | null;
}