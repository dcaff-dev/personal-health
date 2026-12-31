
export interface ReviewCandidate {
  record_type?: unknown;
  title?: unknown;
  occurred_on?: unknown;
  date_source?: unknown;
  numeric_value?: unknown;
  numeric_unit?: unknown;
  issues?: unknown;
  warnings?: unknown;
  classification?: unknown;
  record_kind?: unknown;
  confidence?: unknown;
}

export interface ReviewReadiness {
  ready: boolean;
  blocking_reasons: string[];
}

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

function validDate(value: unknown): boolean {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const parsed = new Date(`${value}T12:00:00.000Z`);

  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

export function evaluateReviewReadiness(
  candidate: ReviewCandidate,
): ReviewReadiness {
  const reasons: string[] = [];

  if (
    typeof candidate.record_type !== "string" ||
    !candidate.record_type.trim()
  ) {
    reasons.push("A recognized record type is required.");
  }

  if (
    typeof candidate.title !== "string" ||
    !candidate.title.trim()
  ) {
    reasons.push("A title is required.");
  }

  if (!validDate(candidate.occurred_on)) {
    reasons.push("A valid occurrence date is required.");
  }

  const dateSources = [
    "explicit",
    "relative",
    "inferred",
    "unknown",
  ];

  if (!dateSources.includes(String(candidate.date_source))) {
    reasons.push("Date provenance is missing or invalid.");
  } else if (candidate.date_source === "unknown") {
    reasons.push("The date provenance is unknown and needs review.");
  }

  if (
    candidate.record_kind !== "event" &&
    candidate.record_kind !== "observation"
  ) {
    reasons.push("The record must be classified as an event or observation.");
  }

  if (
    candidate.numeric_value !== undefined &&
    candidate.numeric_value !== null &&
    (
      typeof candidate.numeric_value !== "number" ||
      !Number.isFinite(candidate.numeric_value)
    )
  ) {
    reasons.push("The numeric value must be finite.");
  }

  if (
    typeof candidate.numeric_value === "number" &&
    (
      typeof candidate.numeric_unit !== "string" ||
      !candidate.numeric_unit.trim()
    )
  ) {
    reasons.push("A unit is required for the numeric value.");
  }

  if (
    candidate.numeric_unit !== undefined &&
    candidate.numeric_unit !== null &&
    typeof candidate.numeric_unit !== "string"
  ) {
    reasons.push("The numeric unit is invalid.");
  }

  const classification = candidate.classification;

  if (!isObject(classification)) {
    reasons.push("A recognized classification is required.");
  } else {
    const classificationConfidence = classification.confidence;

    if (
      typeof classificationConfidence !== "number" ||
      !Number.isFinite(classificationConfidence) ||
      classificationConfidence < 0.7
    ) {
      reasons.push("Classification confidence is too low.");
    }
  }

  if (
    typeof candidate.confidence !== "number" ||
    !Number.isFinite(candidate.confidence) ||
    candidate.confidence < 0.7
  ) {
    reasons.push("Extraction confidence is too low.");
  }

  if (Array.isArray(candidate.issues)) {
    for (const issue of candidate.issues) {
      if (typeof issue === "string" && issue.trim()) {
        reasons.push(issue);
      }
    }
  }

  if (Array.isArray(candidate.warnings)) {
    for (const warning of candidate.warnings) {
      if (
        typeof warning === "string" &&
        /ambiguous|uncertain|conflict|incomplete|unclassified/i.test(warning)
      ) {
        reasons.push(warning);
      }
    }
  }

  return {
    ready: reasons.length === 0,
    blocking_reasons: [...new Set(reasons)],
  };
}
