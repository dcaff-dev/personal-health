import type {
  JsonValue,
  RecordType,
  ValueStatus,
} from "@/lib/types";

import type {
  DateSource,
  RecordComponentType,
  RecordKind,
} from "@/lib/records/component-types";

export type SemanticDateSource = DateSource;

export interface SemanticAttribute {
  key: string;
  value: JsonValue;
  unit?: string | null;
  confidence: number;
}

export interface SemanticComponent {
  component_id: string;
  parent_component_id: string | null;
  component_type: RecordComponentType;
  name: string | null;
  position: number;
  data: Record<string, JsonValue>;
  source_excerpt: string | null;
  value_status: ValueStatus;
  confidence: number | null;
}

export interface SemanticEvent {
  event_id: string;
  record_kind: "event";
  record_type: RecordType;
  category: string;
  subcategory: string | null;
  title: string;
  occurred_on: string | null;
  date_source: SemanticDateSource;
  numeric_value: number | null;
  numeric_unit: string | null;
  value_status: ValueStatus;
  confidence: number;
  source_excerpt: string | null;
  attributes: SemanticAttribute[];
  components: SemanticComponent[];
  warnings: string[];
}

export interface SemanticObservation {
  observation_id: string;
  record_kind: "observation";
  record_type: RecordType;
  category: string;
  subcategory: string | null;
  title: string;
  occurred_on: string | null;
  date_source: SemanticDateSource;
  numeric_value: number | null;
  numeric_unit: string | null;
  value_status: ValueStatus;
  confidence: number;
  source_excerpt: string | null;
  attributes: SemanticAttribute[];
  warnings: string[];
}

export interface SemanticRelationship {
  source_id: string;
  target_id: string;
  relationship: string;
  confidence: number;
}

export interface SemanticUnresolvedItem {
  text: string;
  reason: string;
  related_record_ids: string[];
}

export interface SemanticExtraction {
  events: SemanticEvent[];
  observations: SemanticObservation[];
  relationships: SemanticRelationship[];
  unresolved: SemanticUnresolvedItem[];
  overall_confidence: number;
}

export interface ExtractionInput {
  originalText: string;
  submittedAt: string;
  timezone?: string;
}

export interface ExtractionValidationIssue {
  path: string;
  message: string;
}

export interface ExtractionValidationResult {
  valid: boolean;
  issues: ExtractionValidationIssue[];
}