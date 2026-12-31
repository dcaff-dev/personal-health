"use client";

import { useCallback, useEffect, useState } from "react";

interface CandidateAttribute {
  name: string;
  value: string | number | boolean;
  unit?: string;
}

interface CandidateClassification {
  category?: string;
  subcategory?: string | null;
  confidence?: number;
  interpretation_notes?: string[];
}

interface Candidate {
  line_number: number;
  original_line?: string;
  record_type: string | null;
  occurred_on: string | null;
  title: string | null;
  numeric_value: number | null;
  numeric_unit: string | null;
  attributes?: CandidateAttribute[];
  classification?: CandidateClassification | null;
  warnings?: string[];
  issues: string[];
  ready_for_review: boolean;
  status?: string;
  record_id?: string | null;
}

interface Submission {
  id: string;
  original_text: string | null;
  submitted_at: string;
  processing_status: string;
  processing_error: string | null;
}

interface ReviewData {
  submission: Submission;
  processing: {
    engine?: string | null;
    version?: number | null;
    provider?: string | null;
    candidates: Candidate[];
    line_issues: Array<{
      line_number: number;
      original_line: string;
      issue: string;
    }>;
    summary?: {
      lines_seen: number;
      candidates_created: number;
      candidates_with_issues: number;
      clean_candidates: number;
    };
  };
}

const RECORD_TYPES = [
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

type EditableField =
  | "record_type"
  | "occurred_on"
  | "title"
  | "numeric_value"
  | "numeric_unit";

function sameValue(
  first: string | number | null | undefined,
  second: string | number | null | undefined,
): boolean {
  if (first === null || first === undefined || first === "") {
    return second === null || second === undefined || second === "";
  }

  if (second === null || second === undefined || second === "") {
    return false;
  }

  return first === second;
}

function candidateHasChanges(
  original: Candidate,
  draft: Candidate,
): boolean {
  return (
    !sameValue(original.record_type, draft.record_type) ||
    !sameValue(original.occurred_on, draft.occurred_on) ||
    !sameValue(original.title, draft.title) ||
    !sameValue(original.numeric_value, draft.numeric_value) ||
    !sameValue(original.numeric_unit, draft.numeric_unit)
  );
}

export default function ReviewPage() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [review, setReview] = useState<ReviewData | null>(null);
  const [drafts, setDrafts] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busyCandidate, setBusyCandidate] = useState<number | null>(null);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/submissions", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load submissions.");
      }

      setSubmissions(result.submissions || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load submissions.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReview = useCallback(async (id: string) => {
    if (!id) {
      setReview(null);
      setDrafts([]);
      return;
    }

    setReviewLoading(true);
    setError("");
    setMessage("");
    setReview(null);
    setDrafts([]);

    try {
      const response = await fetch(
        `/api/submissions/${id}/review`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load review.");
      }

      const nextReview: ReviewData = {
        submission: result.submission,
        processing: result.processing,
      };

      setReview(nextReview);
      setDrafts(nextReview.processing.candidates || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load review.",
      );
      setReview(null);
      setDrafts([]);
    } finally {
      setReviewLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  useEffect(() => {
    if (selectedId) {
      void loadReview(selectedId);
    } else {
      setReview(null);
      setDrafts([]);
    }
  }, [selectedId, loadReview]);

  function updateDraft(
    index: number,
    field: EditableField,
    value: string | number | null,
  ) {
    setDrafts((current) =>
      current.map((candidate, candidateIndex) =>
        candidateIndex === index
          ? { ...candidate, [field]: value }
          : candidate,
      ),
    );
  }

  async function saveCandidate(index: number) {
    if (!selectedId || !review) return;

    const original = review.processing.candidates[index];
    const draft = drafts[index];

    if (!original || !draft) return;

    const changes: Record<string, unknown> = {};

    if (!sameValue(original.record_type, draft.record_type)) {
      changes.record_type = draft.record_type;
    }

    if (!sameValue(original.occurred_on, draft.occurred_on)) {
      changes.occurred_on = draft.occurred_on;
    }

    if (!sameValue(original.title, draft.title)) {
      changes.title = draft.title || null;
    }

    if (!sameValue(original.numeric_value, draft.numeric_value)) {
      changes.numeric_value = draft.numeric_value;
    }

    if (!sameValue(original.numeric_unit, draft.numeric_unit)) {
      changes.numeric_unit = draft.numeric_unit || null;
    }

    if (Object.keys(changes).length === 0) return;

    setBusyCandidate(index);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/submissions/${selectedId}/review`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            candidateIndex: index,
            changes,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not save candidate.");
      }

      const savedCandidate = result.candidate as Candidate;

      setReview((current) => {
        if (!current) return current;

        const candidates = [...current.processing.candidates];
        candidates[index] = savedCandidate;

        return {
          ...current,
          processing: {
            ...current.processing,
            candidates,
          },
        };
      });

      setDrafts((current) =>
        current.map((candidate, candidateIndex) =>
          candidateIndex === index
            ? savedCandidate
            : candidate,
        ),
      );

      setMessage("Candidate changes saved.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save candidate.",
      );
    } finally {
      setBusyCandidate(null);
    }
  }

  async function approveCandidate(index: number) {
    if (!selectedId || !review) return;

    const original = review.processing.candidates[index];
    const draft = drafts[index];

    if (
      !original ||
      !draft ||
      candidateHasChanges(original, draft)
    ) {
      setError("Save your candidate changes before approving.");
      return;
    }

    const confirmed = window.confirm(
      "Approve this candidate and save it as a health record?",
    );

    if (!confirmed) return;

    setBusyCandidate(index);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/submissions/${selectedId}/approve`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            candidateIndex: index,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not approve candidate.");
      }

      await loadReview(selectedId);
      setMessage(result.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not approve candidate.",
      );
    } finally {
      setBusyCandidate(null);
    }
  }

  const candidates = review?.processing.candidates || [];

  return (
    <main className="page-shell">
      <div className="page-heading">
        <div>
          <p className="eyebrow">DATA MANAGEMENT</p>
          <h1>Review submissions</h1>
          <p className="page-description">
            Check extracted information before it becomes part of your health records.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            void loadSubmissions();
            if (selectedId) void loadReview(selectedId);
          }}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="form-message error-message">
          {error}
        </div>
      )}

      {message && (
        <div className="form-message success-message">
          {message}
        </div>
      )}

      <section className="review-layout">
        <aside className="review-sidebar">
          <h2>Submissions</h2>

          {loading ? (
            <p>Loading submissions...</p>
          ) : submissions.length === 0 ? (
            <p>No submissions found.</p>
          ) : (
            <div className="review-submission-list">
              {submissions.map((submission) => (
                <button
                  type="button"
                  key={submission.id}
                  className={`review-submission ${
                    selectedId === submission.id ? "selected" : ""
                  }`}
                  onClick={() => setSelectedId(submission.id)}
                >
                  <strong>
                    {new Date(submission.submitted_at).toLocaleString()}
                  </strong>
                  <span>{submission.processing_status}</span>
                  <small>
                    {submission.original_text?.slice(0, 90) ||
                      "Empty submission"}
                  </small>
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className="review-content">
          {!selectedId && (
            <div className="empty-state">
              <h2>Select a submission</h2>
              <p>
                Choose a submission to inspect its extracted candidates.
              </p>
            </div>
          )}

          {reviewLoading && <p>Loading candidate review...</p>}

          {review && !reviewLoading && (
            <>
              <div className="review-original">
                <div className="section-heading-row">
                  <h2>Original submission</h2>
                  <span className="status-pill">
                    {review.submission.processing_status}
                  </span>
                </div>

                <pre>{review.submission.original_text}</pre>
              </div>

              <div className="review-section-heading">
                <div>
                  <h2>Extracted candidates</h2>
                  <p>
                    {candidates.length} candidate
                    {candidates.length === 1 ? "" : "s"} found
                  </p>
                </div>
              </div>

              {candidates.length === 0 && (
                <div className="empty-state">
                  <p>
                    No structured candidates were extracted from this submission.
                  </p>
                </div>
              )}

              {candidates.map((candidate, index) => {
                const draft = drafts[index] || candidate;
                const approved =
                  candidate.status === "approved" ||
                  candidate.status === "approving";
                const busy = busyCandidate === index;
                const dirty = candidateHasChanges(candidate, draft);

                return (
                  <article
                    className="candidate-card"
                    key={`${candidate.line_number}-${index}`}
                  >
                    <div className="candidate-heading">
                      <div>
                        <span className="candidate-number">
                          Candidate {index + 1}
                        </span>
                        <span className="candidate-line">
                          Source line {candidate.line_number}
                        </span>
                      </div>

                      <span
                        className={`status-pill ${
                          approved ? "approved" : "pending"
                        }`}
                      >
                        {approved
                          ? candidate.status === "approving"
                            ? "Approving"
                            : "Approved"
                          : candidate.ready_for_review
                            ? "Ready for approval"
                            : "Needs review"}
                      </span>
                    </div>

                    {candidate.original_line && (
                      <div className="review-original">
                        <small>Extracted from</small>
                        <p>{candidate.original_line}</p>
                      </div>
                    )}

                    <div className="candidate-fields">
                      <label>
                        Record type
                        <select
                          value={draft.record_type || ""}
                          disabled={approved || busy}
                          onChange={(event) =>
                            updateDraft(
                              index,
                              "record_type",
                              event.target.value,
                            )
                          }
                        >
                          <option value="" disabled>
                            Select type
                          </option>
                          {RECORD_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Date
                        <input
                          type="date"
                          value={draft.occurred_on || ""}
                          disabled={approved || busy}
                          onChange={(event) =>
                            updateDraft(
                              index,
                              "occurred_on",
                              event.target.value,
                            )
                          }
                        />
                      </label>

                      <label className="candidate-full-width">
                        Title
                        <input
                          type="text"
                          maxLength={500}
                          value={draft.title || ""}
                          disabled={approved || busy}
                          onChange={(event) =>
                            updateDraft(
                              index,
                              "title",
                              event.target.value,
                            )
                          }
                        />
                      </label>

                      <label>
                        Numeric value
                        <input
                          type="number"
                          step="any"
                          value={draft.numeric_value ?? ""}
                          disabled={approved || busy}
                          onChange={(event) =>
                            updateDraft(
                              index,
                              "numeric_value",
                              event.target.value === ""
                                ? null
                                : Number(event.target.value),
                            )
                          }
                        />
                      </label>

                      <label>
                        Unit
                        <input
                          type="text"
                          maxLength={50}
                          value={draft.numeric_unit || ""}
                          disabled={approved || busy}
                          onChange={(event) =>
                            updateDraft(
                              index,
                              "numeric_unit",
                              event.target.value,
                            )
                          }
                        />
                      </label>
                    </div>

                    {candidate.classification && (
                      <div className="candidate-issues">
                        <strong>Classification</strong>
                        <p>
                          {candidate.classification.category}
                          {candidate.classification.subcategory
                            ? ` / ${candidate.classification.subcategory}`
                            : ""}
                        </p>
                        {typeof candidate.classification.confidence ===
                          "number" && (
                          <small>
                            Classification confidence:{" "}
                            {Math.round(
                              candidate.classification.confidence * 100,
                            )}
                            %
                          </small>
                        )}
                      </div>
                    )}

                    {candidate.attributes &&
                      candidate.attributes.length > 0 && (
                        <details className="candidate-issues">
                          <summary>
                            Extracted attributes (
                            {candidate.attributes.length})
                          </summary>
                          <ul>
                            {candidate.attributes.map(
                              (attribute, attributeIndex) => (
                                <li key={attributeIndex}>
                                  <strong>{attribute.name}:</strong>{" "}
                                  {String(attribute.value)}
                                  {attribute.unit
                                    ? ` ${attribute.unit}`
                                    : ""}
                                </li>
                              ),
                            )}
                          </ul>
                        </details>
                      )}

                    {candidate.warnings &&
                      candidate.warnings.length > 0 && (
                        <div className="candidate-issues">
                          <strong>Warnings</strong>
                          <ul>
                            {candidate.warnings.map(
                              (warning, warningIndex) => (
                                <li key={warningIndex}>{warning}</li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}

                    {candidate.issues?.length > 0 && (
                      <div className="candidate-issues">
                        <strong>Items to correct</strong>
                        <ul>
                          {candidate.issues.map((issue, issueIndex) => (
                            <li key={issueIndex}>{issue}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="candidate-actions">
                      {approved ? (
                        <span className="approved-record">
                          Saved record: {candidate.record_id || "Approved"}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={!dirty || busy}
                            onClick={() => void saveCandidate(index)}
                          >
                            {busy ? "Saving..." : "Save changes"}
                          </button>

                          <button
                            type="button"
                            className="primary-button"
                            disabled={
                              !candidate.ready_for_review ||
                              dirty ||
                              busy
                            }
                            onClick={() => void approveCandidate(index)}
                          >
                            {busy ? "Working..." : "Approve candidate"}
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}

              {review.processing.line_issues.length > 0 && (
                <section className="line-issues">
                  <h2>Lines not interpreted</h2>

                  {review.processing.line_issues.map((issue, index) => (
                    <div key={index}>
                      <strong>Line {issue.line_number || "?"}</strong>
                      <p>{issue.original_line}</p>
                      <small>{issue.issue}</small>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </section>
      </section>
    </main>
  );
}