
"use client";

import { useState } from "react";

interface ProcessResult {
  success: boolean;
  message?: string;
  automatically_saved?: number;
  needs_review?: boolean;
  extraction?: {
    candidates: Array<{
      line_number: number;
      record_type: string | null;
      title: string | null;
      occurred_on: string | null;
      numeric_value: number | null;
      numeric_unit: string | null;
      status?: string;
      issues: string[];
    }>;
    summary: {
      lines_seen: number;
      candidates_created: number;
      candidates_with_issues: number;
      clean_candidates: number;
    };
  };
}

export default function InputPage() {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!text.trim() || submitting) return;

    setSubmitting(true);
    setError("");
    setResult(null);

    try {
      const submissionResponse = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          originalText: text.trim(),
          inputMethod: "manual",
        }),
      });

      const submissionResult = await submissionResponse.json();

      if (!submissionResponse.ok || !submissionResult.success) {
        throw new Error(
          submissionResult.message || "The submission could not be saved."
        );
      }

      const submissionId = submissionResult.submission?.id;

      if (!submissionId) {
        throw new Error(
          "The submission was saved, but its ID was not returned."
        );
      }

      const processResponse = await fetch(
        `/api/submissions/${submissionId}/process`,
        {
          method: "POST",
        }
      );

      const processResult = await processResponse.json();

      if (!processResponse.ok || !processResult.success) {
        throw new Error(
          processResult.message ||
            "The submission was saved, but processing failed. You can retry it from the review page."
        );
      }

      setResult(processResult);
      setText("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while processing your submission."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const savedCount = result?.automatically_saved ?? 0;
  const needsReview = result?.needs_review ?? false;

  return (
    <main className="page-shell">
      <div className="page-heading">
        <div>
          <p className="eyebrow">PERSONAL TRACKER</p>
          <h1>Input</h1>
          <p className="page-description">
            Add information in your own words. Clear entries are saved
            automatically, and anything uncertain is held for review.
          </p>
        </div>
      </div>

      <div className="input-layout">
        <section className="input-main">
          <form onSubmit={handleSubmit}>
            <label className="input-label" htmlFor="submission-text">
              Your submission
            </label>

            <textarea
              id="submission-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={`Example:

type: activity; date: 2026-12-30; title: Easy run

type: sleep; date: 2026-12-29; title: Sleep duration; value: 8; unit: hours

type: performance; date: 2026-12-30; title: Sprint session`}
              rows={12}
              maxLength={20000}
              disabled={submitting}
              required
            />

            <div className="input-form-footer">
              <span>{text.length.toLocaleString()} / 20,000 characters</span>

              <button
                type="submit"
                className="primary-button"
                disabled={submitting || !text.trim()}
              >
                {submitting ? "Processing..." : "Save and process"}
              </button>
            </div>
          </form>

          {error && (
            <div className="form-message error-message">
              {error}
            </div>
          )}

          {result && (
            <section className="processing-result">
              <div className="section-heading-row">
                <h2>Processing complete</h2>
                <span className={`status-pill ${needsReview ? "pending" : "approved"}`}>
                  {needsReview ? "Review needed" : "Saved"}
                </span>
              </div>

              <p>{result.message}</p>

              <div className="processing-stats">
                <div>
                  <strong>{savedCount}</strong>
                  <span>Saved automatically</span>
                </div>

                <div>
                  <strong>
                    {result.extraction?.summary.candidates_created ?? 0}
                  </strong>
                  <span>Candidates found</span>
                </div>

                <div>
                  <strong>
                    {result.extraction?.summary.candidates_with_issues ?? 0}
                  </strong>
                  <span>Need correction</span>
                </div>
              </div>

              {result.extraction?.candidates.map((candidate, index) => (
                <div className="processing-candidate" key={index}>
                  <div>
                    <strong>
                      {candidate.title || candidate.record_type || "Untitled entry"}
                    </strong>
                    <span>
                      {candidate.record_type || "Unclassified"}
                      {candidate.occurred_on
                        ? ` · ${candidate.occurred_on}`
                        : ""}
                    </span>
                  </div>

                  <span className={`status-pill ${
                    candidate.status === "approved" ? "approved" : "pending"
                  }`}>
                    {candidate.status === "approved"
                      ? "Saved"
                      : "Review"}
                  </span>
                </div>
              ))}

              {needsReview && (
                <a className="primary-button review-link" href="/review">
                  Open review page
                </a>
              )}
            </section>
          )}
        </section>

        <aside className="input-side">
          <div className="input-side-card">
            <h2>How it works</h2>
            <ol>
              <li>Enter information in the submission box.</li>
              <li>The system extracts individual records.</li>
              <li>Clear entries are saved automatically.</li>
              <li>Uncertain entries are sent to review.</li>
              <li>Saved records can be corrected later.</li>
            </ol>
          </div>

          <div className="input-side-card">
            <h2>Structured format</h2>
            <p>
              The current local extractor understands one record per line,
              using semicolons between fields.
            </p>
            <p>
              Use <strong>type</strong>, <strong>date</strong>,
              <strong> title</strong>, <strong>value</strong>, and
              <strong> unit</strong>.
            </p>
          </div>

          <div className="input-side-card">
            <h2>Keep your history</h2>
            <p>
              Original submissions are preserved. Editing a saved record
              creates a revision instead of erasing its previous version.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
