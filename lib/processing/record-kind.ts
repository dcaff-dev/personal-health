import type { RecordType } from "@/lib/types";
import type { RecordKind } from "@/lib/records/component-types";

export interface RecordKindInput {
  record_type: RecordType;
  category?: string | null;
  subcategory?: string | null;
  title?: string | null;
}

export interface RecordKindResult {
  record_kind: RecordKind | null;
  reason: string;
}

const OBSERVATION_TYPES = new Set<RecordType>([
  "recovery",
  "context",
  "measurement",
]);

const EVENT_TYPES = new Set<RecordType>([
  "activity",
  "sleep",
  "meal",
  "performance",
  "hydration",
  "supplement",
]);

export function classifyRecordKind(
  input: RecordKindInput,
): RecordKindResult {
  if (OBSERVATION_TYPES.has(input.record_type)) {
    return {
      record_kind: "observation",
      reason: "This record describes a state, measurement, or context.",
    };
  }

  if (EVENT_TYPES.has(input.record_type)) {
    return {
      record_kind: "event",
      reason: "This record describes an occurrence or activity.",
    };
  }

  return {
    record_kind: null,
    reason: "The record type could not be assigned an event kind.",
  };
}