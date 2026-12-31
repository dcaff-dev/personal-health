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

import type {
  SemanticExtraction,
  SemanticEvent,
  SemanticObservation,
  SemanticComponent,
} from "./extraction-schema";

import { assertSemanticExtraction } from "./extraction-validation";

export interface NormalizedComponent {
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

export interface NormalizedRecord {
  id: string;
  record_kind: RecordKind;
  record_type: RecordType;
  category: string;
  subcategory: string | null;
  title: string;
  occurred_on: string | null;
  date_source: DateSource;
  numeric_value: number | null;
  numeric_unit: string | null;
  value_status: ValueStatus;
  confidence: number;
  source_excerpt: string | null;
  payload: Record<string, JsonValue>;
  warnings: string[];
  components: NormalizedComponent[];
  ready_for_review: boolean;
  blocking_reasons: string[];
}

export interface NormalizedSemanticExtraction {
  events: NormalizedRecord[];
  observations: NormalizedRecord[];
  relationships: SemanticExtraction["relationships"];
  unresolved: SemanticExtraction["unresolved"];
  overall_confidence: number;
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeComponent(
  component: SemanticComponent,
): NormalizedComponent {
  return {
    component_id: component.component_id,
    parent_component_id: component.parent_component_id,
    component_type: component.component_type,
    name: component.name
      ? normalizeText(component.name)
      : null,
    position: component.position,
    data: component.data,
    source_excerpt: component.source_excerpt,
    value_status: component.value_status,
    confidence: component.confidence,
  };
}

function readinessReasons(
  record: {
    title: string;
    occurred_on: string | null;
    date_source: DateSource;
    record_kind: RecordKind;
    confidence: number;
    numeric_value: number | null;
    numeric_unit: string | null;
    warnings: string[];
  },
): string[] {
  const reasons: string[] = [];

  if (!record.title.trim()) {
    reasons.push("A title is required.");
  }

  if (!record.occurred_on) {
    reasons.push("The occurrence date is unknown.");
  }

  if (record.date_source === "unknown") {
    reasons.push("Date provenance is unknown.");
  }

  if (record.confidence < 0.7) {
    reasons.push("Extraction confidence is low.");
  }

  if (
    record.numeric_value !== null &&
    !record.numeric_unit
  ) {
    reasons.push("A numeric value was found without a unit.");
  }

  for (const warning of record.warnings) {
    if (
      /ambiguous|uncertain|conflict|incomplete|unclassified/i.test(
        warning,
      )
    ) {
      reasons.push(warning);
    }
  }

  return [...new Set(reasons)];
}

function buildPayload(
  record: SemanticEvent | SemanticObservation,
): Record<string, JsonValue> {
  return {
    category: normalizeText(record.category),
    subcategory: record.subcategory
      ? normalizeText(record.subcategory)
      : null,
    attributes: record.attributes.map((attribute) => ({
      key: normalizeText(attribute.key),
      value: attribute.value,
      unit: attribute.unit ?? null,
      confidence: attribute.confidence,
    })),
  };
}

function normalizeEvent(
  event: SemanticEvent,
): NormalizedRecord {
  const warnings = [
    ...new Set(event.warnings.map(normalizeText)),
  ];

  const normalized = {
    id: event.event_id,
    record_kind: "event" as const,
    record_type: event.record_type,
    category: normalizeText(event.category),
    subcategory: event.subcategory
      ? normalizeText(event.subcategory)
      : null,
    title: normalizeText(event.title),
    occurred_on: event.occurred_on,
    date_source: event.date_source,
    numeric_value: event.numeric_value,
    numeric_unit: event.numeric_unit
      ? normalizeText(event.numeric_unit)
      : null,
    value_status: event.value_status,
    confidence: event.confidence,
    source_excerpt: event.source_excerpt,
    payload: buildPayload(event),
    warnings,
    components: event.components.map(normalizeComponent),
  };

  const blockingReasons = readinessReasons(normalized);

  return {
    ...normalized,
    ready_for_review: blockingReasons.length === 0,
    blocking_reasons: blockingReasons,
  };
}

function normalizeObservation(
  observation: SemanticObservation,
): NormalizedRecord {
  const warnings = [
    ...new Set(observation.warnings.map(normalizeText)),
  ];

  const normalized = {
    id: observation.observation_id,
    record_kind: "observation" as const,
    record_type: observation.record_type,
    category: normalizeText(observation.category),
    subcategory: observation.subcategory
      ? normalizeText(observation.subcategory)
      : null,
    title: normalizeText(observation.title),
    occurred_on: observation.occurred_on,
    date_source: observation.date_source,
    numeric_value: observation.numeric_value,
    numeric_unit: observation.numeric_unit
      ? normalizeText(observation.numeric_unit)
      : null,
    value_status: observation.value_status,
    confidence: observation.confidence,
    source_excerpt: observation.source_excerpt,
    payload: buildPayload(observation),
    warnings,
    components: [],
  };

  const blockingReasons = readinessReasons(normalized);

  return {
    ...normalized,
    ready_for_review: blockingReasons.length === 0,
    blocking_reasons: blockingReasons,
  };
}

export function normalizeSemanticExtraction(
  input: unknown,
): NormalizedSemanticExtraction {
  assertSemanticExtraction(input);

  return {
    events: input.events.map(normalizeEvent),
    observations: input.observations.map(normalizeObservation),
    relationships: input.relationships.map((relationship) => ({
      ...relationship,
      relationship: normalizeText(relationship.relationship),
    })),
    unresolved: input.unresolved.map((item) => ({
      text: item.text,
      reason: normalizeText(item.reason),
      related_record_ids: [...item.related_record_ids],
    })),
    overall_confidence: input.overall_confidence,
  };
}