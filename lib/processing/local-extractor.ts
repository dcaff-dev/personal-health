import type { RecordType } from "@/lib/types";
import {
  classifyFreeText,
  classifyLabel,
  type Classification,
} from "@/lib/processing/taxonomy";

const RECORD_TYPES: RecordType[] = [
  "activity",
  "sleep",
  "meal",
  "recovery",
  "performance",
  "measurement",
  "context",
  "hydration",
  "supplement",
];

const ALLOWED_FIELDS = new Set([
  "type",
  "date",
  "title",
  "value",
  "unit",
]);

export interface ExtractionAttribute {
  name: string;
  value: string | number | boolean;
  unit?: string;
}

export interface ExtractionCandidate {
  line_number: number;
  original_line: string;
  record_type: RecordType | null;
  occurred_on: string | null;
  date_source: "explicit" | "submission_date" | null;
  title: string | null;
  numeric_value: number | null;
  numeric_unit: string | null;
  value_status: "reported";
  classification: Classification | null;
  attributes: ExtractionAttribute[];
  issues: string[];
  warnings: string[];
  ready_for_review: boolean;
}

export interface ExtractionResult {
  engine: "local-rule-extractor";
  version: 2;
  candidates: ExtractionCandidate[];
  line_issues: Array<{
    line_number: number;
    original_line: string;
    issue: string;
  }>;
  summary: {
    lines_seen: number;
    candidates_created: number;
    candidates_with_issues: number;
    clean_candidates: number;
  };
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function dateFromTimestamp(timestamp?: string): string | null {
  if (!timestamp) {
    return null;
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

function extractDate(
  text: string,
  submissionDate: string | null
): {
  date: string | null;
  source: "explicit" | "submission_date" | null;
  cleanedText: string;
  warning: string | null;
} {
  const explicit = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);

  if (explicit) {
    const date = explicit[1];

    if (isValidDate(date)) {
      return {
        date,
        source: "explicit",
        cleanedText: text.replace(explicit[0], "").trim(),
        warning: null,
      };
    }

    return {
      date: null,
      source: null,
      cleanedText: text,
      warning: `Date "${date}" is not a valid calendar date.`,
    };
  }

  const relative = text.match(/\b(today|yesterday)\b/i);

  if (relative && submissionDate) {
    const date = new Date(`${submissionDate}T12:00:00.000Z`);

    if (relative[1].toLowerCase() === "yesterday") {
      date.setUTCDate(date.getUTCDate() - 1);
    }

    const resolved = date.toISOString().slice(0, 10);

    return {
      date: resolved,
      source: "explicit",
      cleanedText: text.replace(relative[0], "").trim(),
      warning: null,
    };
  }

  if (submissionDate) {
    return {
      date: submissionDate,
      source: "submission_date",
      cleanedText: text,
      warning: "Date was inferred from the submission date.",
    };
  }

  return {
    date: null,
    source: null,
    cleanedText: text,
    warning: "A date could not be determined.",
  };
}

function extractDistance(text: string): ExtractionAttribute[] {
  const attributes: ExtractionAttribute[] = [];

  const distance = text.match(
    /\b(\d+(?:\.\d+)?)\s*(km|kilometers?|kilometres?|mi|miles?|meters?|metres?|m)\b/i
  );

  if (distance) {
    let unit = distance[2].toLowerCase();

    if (unit.startsWith("kilometer") || unit.startsWith("kilometre")) {
      unit = "km";
    } else if (unit === "miles" || unit === "mile") {
      unit = "mi";
    } else if (unit === "meters" || unit === "metres" || unit === "meter" || unit === "metre") {
      unit = "m";
    }

    attributes.push({
      name: "distance",
      value: Number(distance[1]),
      unit,
    });
  }

  return attributes;
}

function extractDuration(text: string): ExtractionAttribute[] {
  const attributes: ExtractionAttribute[] = [];

  const duration = text.match(
    /\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/i
  );

  if (duration) {
    const rawUnit = duration[2].toLowerCase();

    const unit = rawUnit.startsWith("hour") || rawUnit.startsWith("hr")
      ? "hours"
      : rawUnit.startsWith("min")
        ? "minutes"
        : "seconds";

    attributes.push({
      name: "duration",
      value: Number(duration[1]),
      unit,
    });
  }

  return attributes;
}

function extractAttributes(text: string): ExtractionAttribute[] {
  return [
    ...extractDistance(text),
    ...extractDuration(text),
  ];
}

function createCandidate(args: {
  line: string;
  lineNumber: number;
  classification: Classification | null;
  title: string | null;
  numericValue?: number | null;
  numericUnit?: string | null;
  occurredOn: string | null;
  dateSource: "explicit" | "submission_date" | null;
  warnings?: string[];
  issues?: string[];
}): ExtractionCandidate {
  const issues = [...(args.issues ?? [])];
  const warnings = [...(args.warnings ?? [])];

  if (!args.classification) {
    issues.push("The entry could not be assigned to a recognized category.");
  }

  if (!args.occurredOn) {
    issues.push("A valid date is required.");
  }

  if (!args.title) {
    issues.push("A title or description is required.");
  }

  if (args.title && args.title.length > 500) {
    issues.push("Title cannot exceed 500 characters.");
  }

  const numericValue = args.numericValue ?? null;
  const numericUnit = args.numericUnit ?? null;

  if (numericValue !== null && !Number.isFinite(numericValue)) {
    issues.push("Numeric value must be finite.");
  }

  if (numericUnit && numericUnit.length > 50) {
    issues.push("Unit cannot exceed 50 characters.");
  }

  if (numericValue !== null && !numericUnit) {
    issues.push("A unit is required for a numeric value.");
  }

  if (numericValue === null && numericUnit) {
    issues.push("A unit was supplied without a numeric value.");
  }

  return {
    line_number: args.lineNumber,
    original_line: args.line,
    record_type: args.classification?.record_type ?? null,
    occurred_on: args.occurredOn,
    date_source: args.dateSource,
    title: args.title,
    numeric_value: numericValue,
    numeric_unit: numericUnit,
    value_status: "reported",
    classification: args.classification,
    attributes: extractAttributes(args.line),
    issues,
    warnings,
    ready_for_review: issues.length === 0,
  };
}

function parseStructuredLine(
  line: string,
  lineNumber: number,
  submissionDate: string | null
): ExtractionCandidate | null {
  if (!/^type\s*:/i.test(line)) {
    return null;
  }

  const fields: Record<string, string> = {};
  const issues: string[] = [];

  for (const part of line.split(";")) {
    const separator = part.indexOf(":");

    if (separator === -1) {
      issues.push(`The field "${part.trim()}" must use key: value format.`);
      continue;
    }

    const key = part.slice(0, separator).trim().toLowerCase();
    const value = part.slice(separator + 1).trim();

    if (!ALLOWED_FIELDS.has(key)) {
      issues.push(`Unknown field "${key}".`);
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      issues.push(`The field "${key}" appears more than once.`);
      continue;
    }

    fields[key] = value;
  }

  const rawType = fields.type?.toLowerCase() ?? "";

  const recordType = RECORD_TYPES.includes(rawType as RecordType)
    ? (rawType as RecordType)
    : null;

  let classification: Classification | null = null;

  if (recordType) {
  const scoringMap = {
    activity: ["activity_level", "exercise_alignment"],
    sleep: ["sleep"],
    meal: ["nutrition"],
    recovery: ["recovery"],
    performance: ["exercise_alignment"],
    measurement: [],
    context: [],
    hydration: ["nutrition"],
    supplement: ["nutrition"],
  } as const;

  classification = {
    record_type: recordType,
    category: recordType === "meal" ||
      recordType === "hydration" ||
      recordType === "supplement"
      ? "nutrition"
      : recordType,
    subcategory: recordType,
    matched_label: recordType,
    confidence: 1,
    scoring_dimensions: [...scoringMap[recordType]],
    contextual_dimensions: [],
    interpretation_notes: [],
  };
}


  if (!recordType) {
    issues.push(`Unsupported record type "${fields.type ?? ""}".`);
  }

  const dateResult = extractDate(
    fields.date ?? "",
    submissionDate
  );

  if (!fields.date) {
    dateResult.date = null;
    dateResult.source = null;
  }

  if (fields.date && !isValidDate(fields.date)) {
    issues.push(`Date "${fields.date}" must be YYYY-MM-DD.`);
  }

  let numericValue: number | null = null;

  if (fields.value !== undefined) {
    const parsed = Number(fields.value);

    if (!fields.value.trim() || !Number.isFinite(parsed)) {
      issues.push("Value must be a finite number.");
    } else {
      numericValue = parsed;
    }
  }

  const numericUnit = fields.unit?.trim() || null;
  const title = fields.title?.trim() || null;

  return createCandidate({
    line,
    lineNumber,
    classification,
    title,
    numericValue,
    numericUnit,
    occurredOn: fields.date && isValidDate(fields.date)
      ? fields.date
      : null,
    dateSource: fields.date && isValidDate(fields.date)
      ? "explicit"
      : null,
    issues,
  });
}

function parseNaturalLine(
  line: string,
  lineNumber: number,
  submissionDate: string | null
): ExtractionCandidate {
  const separator = line.indexOf(":");

  let label: string | null = null;
  let description = line;

  if (separator > 0 && separator < 60) {
    label = line.slice(0, separator).trim();
    description = line.slice(separator + 1).trim();
  }

  let classification = label
    ? classifyLabel(label)
    : null;

  if (!classification) {
    classification = classifyFreeText(description);
  }

  if (!classification && label) {
    classification = classifyFreeText(label);
  }

  const dateResult = extractDate(
    description,
    submissionDate
  );

  if (dateResult.warning) {
    // Submission-date inference is useful, but remains visible.
  }

  let title = dateResult.cleanedText.trim();

  if (label && classification) {
    title = title || `${classification.subcategory}`;
  }

  if (classification?.subcategory === "mood") {
    title = `Mood: ${title}`;
  }

  const attributes = extractAttributes(description);

  const distance = attributes.find(
    (attribute) => attribute.name === "distance"
  );

  return createCandidate({
    line,
    lineNumber,
    classification,
    title: title || null,
    numericValue: distance ? Number(distance.value) : null,
    numericUnit: distance?.unit ?? null,
    occurredOn: dateResult.date,
    dateSource: dateResult.source,
    warnings: dateResult.warning ? [dateResult.warning] : [],
  });
}

export function extractSubmission(
  originalText: string,
  submittedAt?: string
): ExtractionResult {
  const submissionDate = dateFromTimestamp(submittedAt);

  const lines = originalText
    .split(/\r?\n/)
    .map((line, index) => ({
      text: line.trim(),
      lineNumber: index + 1,
    }))
    .filter((line) => line.text.length > 0);

  const candidates: ExtractionCandidate[] = [];
  const lineIssues: ExtractionResult["line_issues"] = [];

  for (const line of lines) {
    if (line.text.startsWith("#")) {
      continue;
    }

    const structured = parseStructuredLine(
      line.text,
      line.lineNumber,
      submissionDate
    );

    const candidate = structured ??
      parseNaturalLine(
        line.text,
        line.lineNumber,
        submissionDate
      );

    if (!candidate) {
      lineIssues.push({
        line_number: line.lineNumber,
        original_line: line.text,
        issue: "The line could not be interpreted.",
      });
      continue;
    }

    candidates.push(candidate);
  }

  if (candidates.length === 0 && lineIssues.length === 0) {
    lineIssues.push({
      line_number: 0,
      original_line: "",
      issue: "No event lines were found in this submission.",
    });
  }

  return {
    engine: "local-rule-extractor",
    version: 2,
    candidates,
    line_issues: lineIssues,
    summary: {
      lines_seen: lines.length,
      candidates_created: candidates.length,
      candidates_with_issues: candidates.filter(
        (candidate) => !candidate.ready_for_review
      ).length,
      clean_candidates: candidates.filter(
        (candidate) => candidate.ready_for_review
      ).length,
    },
  };
}