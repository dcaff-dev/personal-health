
import type { JsonValue } from "@/lib/types";
import type {
  RecordComponentType,
  RecordKind,
  DateSource,
} from "@/lib/records/component-types";

import type {
  ExtractionInput,
  SemanticAttribute,
  SemanticComponent,
  SemanticEvent,
  SemanticObservation,
  SemanticExtraction,
} from "./extraction-schema";

import type {
  ExtractionCandidate,
  ExtractionResult,
} from "./local-extractor";

import { extractMultipleEvents } from "./multi-event-extractor";
import { classifyRecordKind } from "./record-kind";
import { normalizeSemanticExtraction } from "./extraction-normalizer";
import { evaluateReviewReadiness } from "./review-readiness";

export interface IntegratedCandidate extends ExtractionCandidate {
  candidate_id: string;
  record_kind: RecordKind | null;
  date_provenance: DateSource;
  source_excerpt: string;
  components: SemanticComponent[];
  blocking_reasons: string[];
  confidence: number;
}

export interface IntegratedExtractionResult
  extends Omit<ExtractionResult, "candidates"> {
  candidates: IntegratedCandidate[];
  unresolved: SemanticExtraction["unresolved"];
  relationships: SemanticExtraction["relationships"];
  observations: SemanticExtraction["observations"];
  semantic_summary: {
    event_count: number;
    observation_count: number;
    unresolved_count: number;
    relationship_count: number;
    overall_confidence: number;
  };
}

export interface ExtractionProvider {
  readonly id: string;
  extract(input: ExtractionInput): Promise<IntegratedExtractionResult>;
}

function dateSource(candidate: ExtractionCandidate): DateSource {
  if (candidate.date_source === "explicit") return "explicit";

  // The local extractor resolves today/yesterday relative to submission.
  // Its old "submission_date" value means the date was inferred.
  if (candidate.date_source === "submission_date") return "inferred";

  return "unknown";
}

function safeConfidence(candidate: ExtractionCandidate): number {
  const confidence = candidate.classification?.confidence;
  return typeof confidence === "number" &&
    Number.isFinite(confidence)
    ? Math.max(0, Math.min(1, confidence))
    : 0;
}

function makeComponents(
  candidate: ExtractionCandidate,
  candidateId: string,
  confidence: number,
): SemanticComponent[] {
  return candidate.attributes.map((attribute, index) => {
    const data: Record<string, JsonValue> = {
      value: attribute.value,
      unit: attribute.unit ?? null,
    };

    return {
      component_id: `${candidateId}-component-${index + 1}`,
      parent_component_id: null,
      component_type: "measurement" as RecordComponentType,
      name: attribute.name,
      position: index,
      data,
      source_excerpt: candidate.original_line,
      value_status: "reported",
      confidence,
    };
  });
}

function toSemanticRecord(
  candidate: ExtractionCandidate,
  candidateId: string,
): SemanticEvent | SemanticObservation | null {
  const classification = candidate.classification;

  if (!classification) return null;

  const kindResult = classifyRecordKind({
    record_type: classification.record_type,
    category: classification.category,
    subcategory: classification.subcategory,
    title: candidate.title,
  });

  if (!kindResult.record_kind) return null;

  const confidence = safeConfidence(candidate);
  const attributes: SemanticAttribute[] = candidate.attributes.map(
    (attribute) => ({
      key: attribute.name,
      value: attribute.value,
      unit: attribute.unit ?? null,
      confidence,
    }),
  );

  const shared = {
    record_type: classification.record_type,
    category: classification.category,
    subcategory: classification.subcategory ?? null,
    title: candidate.title ?? candidate.original_line,
    occurred_on: candidate.occurred_on,
    date_source: dateSource(candidate),
    numeric_value: candidate.numeric_value,
    numeric_unit: candidate.numeric_unit,
    value_status: candidate.value_status,
    confidence,
    source_excerpt: candidate.original_line,
    attributes,
    warnings: [...candidate.warnings],
  };

  if (kindResult.record_kind === "event") {
    return {
      ...shared,
      event_id: candidateId,
      record_kind: "event",
      components: makeComponents(candidate, candidateId, confidence),
    };
  }

  return {
    ...shared,
    observation_id: candidateId,
    record_kind: "observation",
  };
}

function makeUnresolved(
  result: ExtractionResult,
): SemanticExtraction["unresolved"] {
  const unresolved: SemanticExtraction["unresolved"] = [];

  for (const candidate of result.candidates) {
    if (!candidate.classification) {
      unresolved.push({
        text: candidate.original_line,
        reason: "The entry could not be assigned a reliable record classification.",
        related_record_ids: [],
      });
    }
  }

  for (const issue of result.line_issues) {
    unresolved.push({
      text: issue.original_line,
      reason: issue.issue,
      related_record_ids: [],
    });
  }

  return unresolved;
}

function buildSemanticExtraction(
  result: ExtractionResult,
): SemanticExtraction {
  const events: SemanticEvent[] = [];
  const observations: SemanticObservation[] = [];

  result.candidates.forEach((candidate, index) => {
    const candidateId = `candidate-${candidate.line_number}-${index + 1}`;
    const semantic = toSemanticRecord(candidate, candidateId);

    if (!semantic) return;

    if (semantic.record_kind === "event") {
      events.push(semantic);
    } else {
      observations.push(semantic);
    }
  });

  const confidences = [
    ...events.map((event) => event.confidence),
    ...observations.map((observation) => observation.confidence),
  ];

  const overallConfidence = confidences.length
    ? confidences.reduce((sum, value) => sum + value, 0) /
      confidences.length
    : 0;

  return {
    events,
    observations,
    relationships: [],
    unresolved: makeUnresolved(result),
    overall_confidence: overallConfidence,
  };
}

function enrichCandidates(
  result: ExtractionResult,
  semantic: SemanticExtraction,
): IntegratedCandidate[] {
  const normalized = normalizeSemanticExtraction(semantic);

  const normalizedByExcerpt = new Map<
    string,
    (typeof normalized.events)[number]
  >();

  for (const record of [
    ...normalized.events,
    ...normalized.observations,
  ]) {
    if (record.source_excerpt) {
      normalizedByExcerpt.set(record.source_excerpt, record);
    }
  }

  return result.candidates.map((candidate, index) => {
    const candidateId = `candidate-${candidate.line_number}-${index + 1}`;
    const semanticRecord = toSemanticRecord(candidate, candidateId);

    const kind = semanticRecord?.record_kind ?? null;
    const confidence = safeConfidence(candidate);
    const provenance = dateSource(candidate);
    const normalizedRecord = normalizedByExcerpt.get(
      candidate.original_line,
    );

    const components = semanticRecord?.record_kind === "event"
      ? semanticRecord.components
      : [];

    const readiness = evaluateReviewReadiness({
      record_type: candidate.record_type,
      title: candidate.title,
      occurred_on: candidate.occurred_on,
      date_source: provenance,
      numeric_value: candidate.numeric_value,
      numeric_unit: candidate.numeric_unit,
      issues: candidate.issues,
      classification: candidate.classification,
      record_kind: kind,
      confidence,
    });

    const blockingReasons = [
      ...new Set([
        ...readiness.blocking_reasons,
        ...(normalizedRecord?.blocking_reasons ?? []),
      ]),
    ];

    return {
      ...candidate,
      candidate_id: candidateId,
      record_kind: kind,
      date_provenance: provenance,
      source_excerpt: candidate.original_line,
      components,
      confidence,
      blocking_reasons: blockingReasons,
      ready_for_review: blockingReasons.length === 0,
    };
  });
}

const localProvider: ExtractionProvider = {
  id: "unified-local-extractor",

  async extract(input) {
    const result = extractMultipleEvents(
      input.originalText,
      input.submittedAt,
    );

    const semantic = buildSemanticExtraction(result);
    const candidates = enrichCandidates(result, semantic);

    const normalized = normalizeSemanticExtraction(semantic);

    return {
      ...result,
      candidates,
      unresolved: normalized.unresolved,
      relationships: normalized.relationships,
      observations: semantic.observations,
      summary: {
        ...result.summary,
        candidates_created: candidates.length,
        candidates_with_issues: candidates.filter(
          (candidate) => !candidate.ready_for_review,
        ).length,
        clean_candidates: candidates.filter(
          (candidate) => candidate.ready_for_review,
        ).length,
      },
      semantic_summary: {
        event_count: semantic.events.length,
        observation_count: semantic.observations.length,
        unresolved_count: semantic.unresolved.length,
        relationship_count: semantic.relationships.length,
        overall_confidence: semantic.overall_confidence,
      },
    };
  },
};

export const extractionProvider = localProvider;
