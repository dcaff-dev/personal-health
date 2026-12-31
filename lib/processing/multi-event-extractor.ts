import {
  classifyFreeText,
  type Classification,
} from "./taxonomy";

import {
  extractSubmission,
  type ExtractionCandidate,
  type ExtractionResult,
} from "./local-extractor";

function classifyJumping(text: string): Classification | null {
  if (
    !/\b(jump|jumps|jumped|jumping|hops|hopped|hopping)\b/i.test(text)
  ) {
    return null;
  }

  return {
    record_type: "activity",
    category: "activity",
    subcategory: "jumping",
    matched_label: "jumping",
    confidence: 0.9,
    scoring_dimensions: [
      "activity_level",
      "exercise_alignment",
    ],
    contextual_dimensions: ["recovery"],
    interpretation_notes: [
      "Jumping activity recognized by the multi-event extractor.",
    ],
  };
}

function classifySprintRepetitions(
  text: string,
): Classification | null {
  const pattern =
    /\b\d+\s+(?:runs?|reps?|repetitions?)\s+of\s+\d+(?:\.\d+)?\s*(?:m|meters?|metres?)\b/i;

  if (!pattern.test(text)) {
    return null;
  }

  return {
    record_type: "activity",
    category: "activity",
    subcategory: "sprinting",
    matched_label: "sprint repetitions",
    confidence: 0.9,
    scoring_dimensions: [
      "activity_level",
      "exercise_alignment",
    ],
    contextual_dimensions: ["recovery"],
    interpretation_notes: [
      "Repeated short-distance runs recognized as sprint training.",
    ],
  };
}

function classifyFragment(text: string): Classification | null {
  return (
    classifySprintRepetitions(text) ??
    classifyJumping(text) ??
    classifyFreeText(text)
  );
}

function removeLeadingConnectors(text: string): string {
  return text
    .replace(
      /^(and|then|afterwards|after that|later|also)\s+/i,
      "",
    )
    .trim();
}

function splitSentence(sentence: string): string[] {
  const parts = sentence
    .split(/\s+(?:then|afterwards|after that)\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const results: string[] = [];

  for (const part of parts) {
    const commaParts = part
      .split(/,\s*/)
      .map((item) => item.trim())
      .filter(Boolean);

    let current = "";

    for (const commaPart of commaParts) {
      if (!current) {
        current = commaPart;
        continue;
      }

      const combined = `${current}, ${commaPart}`;

      if (
        classifyFragment(current) &&
        classifyFragment(commaPart)
      ) {
        results.push(current);
        current = commaPart;
      } else {
        current = combined;
      }
    }

    if (current) {
      results.push(current);
    }
  }

  const finalResults: string[] = [];

  for (const part of results) {
    const conjunctionParts = part.split(/\s+and\s+/i);

    if (conjunctionParts.length === 2) {
      const left = conjunctionParts[0].trim();
      const right = conjunctionParts[1].trim();

      if (
        classifyFragment(left) &&
        classifyFragment(right)
      ) {
        finalResults.push(left, right);
        continue;
      }
    }

    finalResults.push(part);
  }

  return finalResults;
}

function splitIntoFragments(text: string): string[] {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/\n+/g, ". ")
    .trim();

  if (!normalized) {
    return [];
  }

  return normalized
    .split(/(?<=[.!?])\s+/)
    .flatMap(splitSentence)
    .map(removeLeadingConnectors)
    .filter((part) => part.length >= 3);
}

function createCandidate(
  fragment: string,
  lineNumber: number,
  submittedAt?: string,
  inheritedDate?: string,
): ExtractionCandidate {
  const hasOwnDate =
    /\b(today|yesterday|\d{4}-\d{2}-\d{2})\b/i.test(fragment);

  const extractionText =
    !hasOwnDate && inheritedDate
      ? `${inheritedDate} ${fragment}`
      : fragment;

  const result = extractSubmission(extractionText, submittedAt);
  const base = result.candidates[0];
  const classification = classifyFragment(fragment);

  if (!base) {
    return {
      line_number: lineNumber,
      original_line: fragment,
      record_type: classification?.record_type ?? null,
      occurred_on: null,
      date_source: null,
      title: fragment,
      numeric_value: null,
      numeric_unit: null,
      value_status: "reported",
      classification,
      attributes: [],
      issues: ["The entry could not be parsed."],
      warnings: [],
      ready_for_review: false,
    };
  }

  const finalClassification =
    classification ?? base.classification;

  const issues = base.issues.filter(
    (issue) =>
      issue !==
      "The entry could not be assigned to a recognized category.",
  );

  if (
    /\b(?:slept|sleeping|sleep)\s+(?:(?:for)\s*)?(?:(?:around|about|approximately|roughly)\s*)?$/i.test(
      fragment,
    )
  ) {
    issues.push(
      "Incomplete sleep statement. The amount or timing is missing.",
    );
  }

  if (!finalClassification && !issues.length) {
    issues.push("The entry could not be classified.");
  }

  return {
    ...base,
    line_number: lineNumber,
    original_line: fragment,
    record_type: finalClassification?.record_type ?? null,
    classification: finalClassification,
    issues,
    title: base.title || fragment,
    ready_for_review:
      Boolean(finalClassification) &&
      Boolean(base.occurred_on) &&
      Boolean(base.title) &&
      issues.length === 0,
      warnings: [
  ...base.warnings,
  ...(
    !hasOwnDate && inheritedDate
      ? [`Inherited date context: ${inheritedDate}`]
      : []
  ),
],
  };
}

export function extractMultipleEvents(
  originalText: string,
  submittedAt?: string,
): ExtractionResult {
  const inheritedDate =
  originalText.match(
    /^\s*(today|yesterday|\d{4}-\d{2}-\d{2})\b/i,
  )?.[1];

  const fragments = splitIntoFragments(originalText);

  const candidates = fragments.map((fragment, index) =>
    createCandidate(
      fragment,
      index + 1,
      submittedAt,
      inheritedDate,
    ),
  );

  return {
    engine: "local-rule-extractor",
    version: 2,
    candidates,
    line_issues:
      candidates.length === 0
        ? [
            {
              line_number: 0,
              original_line: originalText,
              issue: "No interpretable event fragments were found.",
            },
          ]
        : [],
    summary: {
      lines_seen: fragments.length,
      candidates_created: candidates.length,
      candidates_with_issues: candidates.filter(
        (candidate) => !candidate.ready_for_review,
      ).length,
      clean_candidates: candidates.filter(
        (candidate) => candidate.ready_for_review,
      ).length,
    },
  };
}