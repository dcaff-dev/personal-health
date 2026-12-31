
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Tab =
  | "Overview"
  | "Activity"
  | "Nutrition"
  | "Recovery"
  | "AI / Input";

type RecordAttribute = {
  name?: string;
  key?: string;
  value: string | number | boolean | null;
  unit?: string | null;
};

type HealthRecord = {
  id: string;
  record_type: string;
  title: string | null;
  occurred_at: string;
  ended_at: string | null;
  numeric_value: number | null;
  numeric_unit: string | null;
  value_status: string;
  source: string;
  payload: Record<string, unknown>;
  status: string;
};

type Goal = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  goal_horizon: string;
};

type ScoreSnapshot = {
  id: string;
  score_date: string;
  score_category: string;
  score: number;
  algorithm_version: string;
  data_confidence: number | null;
};

const tabs: { name: Tab; icon: string }[] = [
  { name: "Overview", icon: "◫" },
  { name: "Activity", icon: "↗" },
  { name: "Nutrition", icon: "◉" },
  { name: "Recovery", icon: "☾" },
  { name: "AI / Input", icon: "✳" },
];

const pageCopy: Record<
  Tab,
  { eyebrow: string; title: string; description: string }
> = {
  Overview: {
    eyebrow: "YOUR PERSONAL DASHBOARD",
    title: "The bigger picture.",
    description:
      "Your well-being, connected. See how the different pieces fit together.",
  },
  Activity: {
    eyebrow: "MOVEMENT & PERFORMANCE",
    title: "Activity.",
    description:
      "Training, everyday movement, and performance in one place.",
  },
  Nutrition: {
    eyebrow: "FOOD & FUEL",
    title: "Nutrition.",
    description:
      "Meals, nutrients, hydration, and the patterns behind them.",
  },
  Recovery: {
    eyebrow: "SLEEP & READINESS",
    title: "Recovery.",
    description:
      "Sleep, stress, soreness, and the context around how you feel.",
  },
  "AI / Input": {
    eyebrow: "YOUR DIGITAL SECRETARY",
    title: "Let's get it logged.",
    description:
      "Tell your secretary what happened. It will organize the information and save it to your private history.",
  },
};

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function titleForRecord(record: HealthRecord) {
  if (record.title?.trim()) return record.title;

  return (
    record.record_type.charAt(0).toUpperCase() +
    record.record_type.slice(1)
  );
}

function payloadText(
  payload: Record<string, unknown>,
  key: string,
): string | null {
  const value = payload[key];

  return typeof value === "string" && value.trim()
    ? value.trim()
    : null;
}

function classificationForRecord(record: HealthRecord) {
  const classification = record.payload.classification;

  if (
    classification &&
    typeof classification === "object" &&
    !Array.isArray(classification)
  ) {
    const value = classification as Record<string, unknown>;

    return {
      category:
        typeof value.category === "string"
          ? value.category
          : null,
      subcategory:
        typeof value.subcategory === "string"
          ? value.subcategory
          : null,
    };
  }

  return {
    category: payloadText(record.payload, "category"),
    subcategory: payloadText(record.payload, "subcategory"),
  };
}

function attributesForRecord(
  record: HealthRecord,
): RecordAttribute[] {
  const attributes = record.payload.attributes;

  if (!Array.isArray(attributes)) return [];

  return attributes.filter(
    (attribute): attribute is RecordAttribute =>
      Boolean(
        attribute &&
          typeof attribute === "object" &&
          !Array.isArray(attribute) &&
          "value" in attribute,
      ),
  );
}

function SectionHeading({
  eyebrow,
  title,
}: {
  eyebrow?: string;
  title: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
      </div>
    </div>
  );
}

function DataCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="score-card">
      <div className="score-card-top">
        <span className="score-card-name">{label}</span>
        <strong className="score-number">{value}</strong>
      </div>
      <p>{detail}</p>
    </div>
  );
}

function RecordList({
  records,
  emptyMessage,
}: {
  records: HealthRecord[];
  emptyMessage: string;
}) {
  if (records.length === 0) {
    return <p className="empty-state">{emptyMessage}</p>;
  }

  return (
    <div className="observation-list">
      {records.map((record) => {
        const classification = classificationForRecord(record);
        const attributes = attributesForRecord(record);

        return (
          <div className="observation" key={record.id}>
            <span className="observation-icon blue-icon">◈</span>

            <div>
              <strong>{titleForRecord(record)}</strong>

              <p>
                {formatDate(record.occurred_at)}
                {record.numeric_value !== null
                  ? ` · ${record.numeric_value} ${
                      record.numeric_unit ?? ""
                    }`
                  : ""}
              </p>

              <p>
                {record.value_status} value · {record.source} source
              </p>

              {(classification.category ||
                classification.subcategory) && (
                <p>
                  {classification.category}
                  {classification.subcategory
                    ? ` / ${classification.subcategory}`
                    : ""}
                </p>
              )}

              {attributes.length > 0 && (
                <details className="record-attributes">
                  <summary>
                    {attributes.length} extracted attribute
                    {attributes.length === 1 ? "" : "s"}
                  </summary>

                  <ul>
                    {attributes.map((attribute, index) => (
                      <li key={index}>
                        <strong>
                          {attribute.name || attribute.key || "Attribute"}:
                        </strong>{" "}
                        {String(attribute.value)}
                        {attribute.unit ? ` ${attribute.unit}` : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function OverviewPage({
  records,
  goals,
  snapshots,
}: {
  records: HealthRecord[];
  goals: Goal[];
  snapshots: ScoreSnapshot[];
}) {
  const activeGoals = goals.filter(
    (goal) => goal.status === "active",
  );

  const recordCounts = useMemo(() => {
    const counts: Record<string, number> = {};

    for (const record of records) {
      counts[record.record_type] =
        (counts[record.record_type] ?? 0) + 1;
    }

    return counts;
  }, [records]);

  const recentRecords = records.slice(0, 6);

  const sleepRecords = records.filter(
    (record) => record.record_type === "sleep",
  );

  const latestScores = useMemo(() => {
    const latest = new Map<string, ScoreSnapshot>();

    for (const snapshot of snapshots) {
      const existing = latest.get(snapshot.score_category);

      if (
        !existing ||
        snapshot.score_date > existing.score_date
      ) {
        latest.set(snapshot.score_category, snapshot);
      }
    }

    return Array.from(latest.values());
  }, [snapshots]);

  return (
    <>
      <section className="hero-grid">
        <div className="card daily-card">
          <div className="daily-card-heading">
            <div>
              <div className="eyebrow">YOUR DATABASE</div>
              <h2>Current snapshot</h2>
            </div>

            <span className="live-pill">
              <span /> LIVE DATA
            </span>
          </div>

          <div className="daily-grade-content">
            <div className="daily-grade-copy">
              <div className="grade-label">
                {records.length} recorded entries
              </div>

              <p>
                Your dashboard is reading from your private account.
                No sample measurements are included.
              </p>

              <div className="grade-comparison">
                {activeGoals.length} active goals
              </div>
            </div>
          </div>

          <div className="daily-card-footer">
            <span>
              Archived and voided records are excluded.
            </span>
            <span className="footer-spark">✳</span>
          </div>
        </div>

        <div className="card insight-card">
          <div className="card-icon orange-icon">✳</div>
          <div className="eyebrow">SCORING STATUS</div>

          <h3>
            {latestScores.length > 0
              ? "Saved scores available."
              : "Your baseline is still forming."}
          </h3>

          <p>
            {latestScores.length > 0
              ? "These are previously saved score snapshots. New scores will appear when the scoring engine is implemented."
              : "Daily and category grades will appear once real scoring rules have been implemented. Missing information is not treated as a bad result."}
          </p>

          <div className="insight-footer">
            <span className="insight-tag">
              {latestScores.length} saved categories
            </span>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <SectionHeading
          eyebrow="YOUR RECORDS"
          title="Data by category"
        />

        <div className="score-grid">
          <DataCard
            label="Activity"
            value={recordCounts.activity ?? 0}
            detail="Recorded activity entries"
          />

          <DataCard
            label="Sleep"
            value={recordCounts.sleep ?? 0}
            detail="Recorded sleep entries"
          />

          <DataCard
            label="Meals"
            value={recordCounts.meal ?? 0}
            detail="Recorded meal entries"
          />

          <DataCard
            label="Recovery"
            value={recordCounts.recovery ?? 0}
            detail="Recovery entries"
          />

          <DataCard
            label="Performance"
            value={recordCounts.performance ?? 0}
            detail="Performance entries"
          />

          <DataCard
            label="Other"
            value={records.filter(
              (record) =>
                ![
                  "activity",
                  "sleep",
                  "meal",
                  "recovery",
                  "performance",
                ].includes(record.record_type),
            ).length}
            detail="Measurements and other context"
          />
        </div>
      </section>

      <section className="lower-grid">
        <div className="card sleep-card">
          <SectionHeading
            eyebrow="RECOVERY"
            title="Recent sleep records"
          />

          <RecordList
            records={sleepRecords.slice(0, 5)}
            emptyMessage="No sleep records have been entered yet."
          />
        </div>

        <div className="card observations-card">
          <SectionHeading
            eyebrow="YOUR PLAN"
            title="Active goals"
          />

          {activeGoals.length === 0 ? (
            <p className="empty-state">
              No active goals have been added yet.
            </p>
          ) : (
            activeGoals.slice(0, 5).map((goal) => (
              <div className="observation" key={goal.id}>
                <span className="observation-icon green-icon">
                  ◎
                </span>

                <div>
                  <strong>{goal.title}</strong>
                  <p>{goal.description || goal.goal_horizon}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="dashboard-section">
        <SectionHeading
          eyebrow="LATEST ENTRIES"
          title="Recent records"
        />

        <RecordList
          records={recentRecords}
          emptyMessage="Your records will appear here when you start logging information."
        />
      </section>
    </>
  );
}

function EmptyModule({
  tab,
  records,
}: {
  tab: Exclude<Tab, "Overview" | "AI / Input">;
  records: HealthRecord[];
}) {
  const matchingRecords = records.filter((record) => {
    if (tab === "Activity") {
      return ["activity", "performance"].includes(
        record.record_type,
      );
    }

    if (tab === "Nutrition") {
      return ["meal", "hydration", "supplement"].includes(
        record.record_type,
      );
    }

    return ["sleep", "recovery"].includes(record.record_type);
  });

  const copy = {
    Activity: {
      icon: "↗",
      title: "Your activity timeline.",
      text: "Training and everyday movement recorded in your account.",
    },
    Nutrition: {
      icon: "◉",
      title: "Your nutrition records.",
      text: "Meals, hydration, and supplements recorded in your account.",
    },
    Recovery: {
      icon: "☾",
      title: "Your recovery records.",
      text: "Sleep and recovery information recorded in your account.",
    },
  }[tab];

  return (
    <div className="card module-intro">
      <div className="module-icon">{copy.icon}</div>
      <div className="eyebrow">DATABASE RECORDS</div>
      <h2>{copy.title}</h2>
      <p>{copy.text}</p>

      <div className="dashboard-section">
        <RecordList
          records={matchingRecords}
          emptyMessage="Nothing recorded in this category yet."
        />
      </div>
    </div>
  );
}

function InputPage({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const [entry, setEntry] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createdCount, setCreatedCount] = useState<number | null>(null);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const originalText = entry.trim();

    if (!originalText || saving) return;

    setSaving(true);
    setMessage("");
    setError("");
    setCreatedCount(null);

    let submissionId: string | null = null;

    try {
      const response = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          originalText,
          inputMethod: "manual",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.id) {
        throw new Error(
          result.message || "Unable to save this submission.",
        );
      }

      submissionId = result.id;
      setEntry("");

      const processResponse = await fetch(
        `/api/submissions/${submissionId}/process`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      const processResult = await processResponse.json();

      if (!processResponse.ok || !processResult.success) {
        throw new Error(
          processResult.message ||
            "Your original note was saved, but processing could not finish.",
        );
      }

      if (processResult.alreadyProcessed) {
        setMessage(
          "This entry was already processed. No duplicate records were created.",
        );
      } else {
        const count = Number(
          processResult.createdRecordCount ?? 0,
        );

        setCreatedCount(count);

        setMessage(
          count === 1
            ? "Your entry was organized and one record was saved."
            : `Your entry was organized and ${count} records were saved.`,
        );
      }

      await onSaved();
    } catch (err) {
      const detail =
        err instanceof Error
          ? err.message
          : "Something went wrong while saving.";

      setError(
        submissionId
          ? `Your original note is safely saved, but processing needs attention. ${detail}`
          : detail,
      );

      if (submissionId) {
        await onSaved();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="input-layout">
      <div className="card input-main">
        <div className="eyebrow">QUICK CAPTURE</div>
        <h2>What's worth logging?</h2>

        <p>
          Write naturally. Your original submission is preserved
          before the secretary organizes it.
        </p>

        <form onSubmit={handleSubmit}>
          <label className="input-label" htmlFor="quick-entry">
            Your entry
          </label>

          <textarea
            id="quick-entry"
            value={entry}
            onChange={(event) => {
              setEntry(event.target.value);
              setMessage("");
              setError("");
              setCreatedCount(null);
            }}
            placeholder="Write a workout, meal, sleep update, recovery note, performance result, or anything else worth tracking..."
            rows={7}
            maxLength={20000}
            required
          />

          <div className="input-form-footer">
            <span>{entry.length} / 20,000 characters</span>

            <button
              className="primary-button"
              type="submit"
              disabled={!entry.trim() || saving}
            >
              {saving ? "Organizing..." : "Send to secretary"}
              <span>↗</span>
            </button>
          </div>
        </form>

        {message && (
          <div className="form-message" role="status">
            <strong>Entry saved</strong>
            <p>{message}</p>
            {createdCount !== null && (
              <p>
                {createdCount} structured{" "}
                {createdCount === 1 ? "record" : "records"} added
                to your health history.
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="data-error" role="alert">
            <strong>Processing needs attention</strong>
            <p>{error}</p>
            <p>
              Your original submission remains preserved. It has not
              been discarded.
            </p>
          </div>
        )}
      </div>

      <div className="input-side">
        <div className="card input-side-card">
          <div className="card-icon blue-icon">✳</div>
          <h3>Your digital secretary.</h3>

          <p>
            Workouts, meals, sleep, recovery notes, performance results,
            and general context can all start here.
          </p>
        </div>

        <div className="card input-side-card">
          <div className="eyebrow">HOW IT WORKS</div>

          <div className="process-step">
            <span>01</span>
            <div>
              <strong>Capture</strong>
              <p>Your original wording is preserved.</p>
            </div>
          </div>

          <div className="process-step">
            <span>02</span>
            <div>
              <strong>Interpret</strong>
              <p>Recognizable information is organized into records.</p>
            </div>
          </div>

          <div className="process-step">
            <span>03</span>
            <div>
              <strong>Remember</strong>
              <p>Structured records become part of your searchable history.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [snapshots, setSnapshots] = useState<ScoreSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const copy = pageCopy[activeTab];

  const loadDashboard = useCallback(async () => {
    setError("");
    setRefreshing(true);

    try {
      const [
        recordsResponse,
        goalsResponse,
        scoresResponse,
      ] = await Promise.all([
        fetch("/api/records", { cache: "no-store" }),
        fetch("/api/goals", { cache: "no-store" }),
        fetch("/api/scores", { cache: "no-store" }),
      ]);

      const [
        recordsResult,
        goalsResult,
        scoresResult,
      ] = await Promise.all([
        recordsResponse.json(),
        goalsResponse.json(),
        scoresResponse.json(),
      ]);

      if (!recordsResponse.ok || !recordsResult.success) {
        throw new Error(
          recordsResult.message || "Unable to load records.",
        );
      }

      if (!goalsResponse.ok || !goalsResult.success) {
        throw new Error(
          goalsResult.message || "Unable to load goals.",
        );
      }

      if (!scoresResponse.ok || !scoresResult.success) {
        throw new Error(
          scoresResult.message ||
            "Unable to load score snapshots.",
        );
      }

      setRecords(
        (recordsResult.records ?? []).filter(
          (record: HealthRecord) =>
            record.status === "active",
        ),
      );

      setGoals(goalsResult.goals ?? []);
      setSnapshots(scoresResult.snapshots ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your dashboard.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const sortedRecords = useMemo(
    () =>
      [...records].sort(
        (a, b) =>
          new Date(b.occurred_at).getTime() -
          new Date(a.occurred_at).getTime(),
      ),
    [records],
  );

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            p<span>.</span>
          </div>

          <div className="brand-name">
            personal<span>tracker</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="nav-list" aria-label="Main navigation">
          {tabs.map((tab) => (
            <button
              className={`nav-item ${
                activeTab === tab.name ? "active" : ""
              }`}
              key={tab.name}
              onClick={() => setActiveTab(tab.name)}
            >
              <span className="nav-icon">{tab.icon}</span>
              <span>{tab.name}</span>

              {activeTab === tab.name && (
                <span className="nav-active-dot" />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-indicator">
            <span /> PRIVATE WORKSPACE
          </div>

          <div className="sidebar-version">
            PERSONAL TRACKER <span>·</span> v0.2
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> {activeTab}
          </div>

          <div className="topbar-right">
            <span className="today-label">
              YOUR PERSONAL OVERVIEW
            </span>
            <div className="avatar">PT</div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">{copy.eyebrow}</div>
              <h1>{copy.title}</h1>
              <p>{copy.description}</p>
            </div>

            <button
              className="date-chip"
              type="button"
              onClick={() => void loadDashboard()}
              disabled={refreshing}
            >
              <span>↻</span>
              {refreshing ? "Refreshing" : "Refresh"}
            </button>
          </div>

          {error && (
            <div className="data-error" role="alert">
              {error}

              <button
                type="button"
                onClick={() => void loadDashboard()}
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="card module-intro">
              <div className="eyebrow">
                YOUR PRIVATE DATABASE
              </div>

              <h2>Loading your records...</h2>
              <p>Connecting the dashboard to your account.</p>
            </div>
          ) : (
            <>
              {activeTab === "Overview" && (
                <OverviewPage
                  records={sortedRecords}
                  goals={goals}
                  snapshots={snapshots}
                />
              )}

              {(activeTab === "Activity" ||
                activeTab === "Nutrition" ||
                activeTab === "Recovery") && (
                <EmptyModule
                  tab={activeTab}
                  records={sortedRecords}
                />
              )}

              {activeTab === "AI / Input" && (
                <InputPage onSaved={loadDashboard} />
              )}
            </>
          )}

          <footer className="page-footer">
            <span>PERSONAL TRACKER</span>

            <span>
              Built around context, not isolated numbers.
              <span className="footer-spark"> ✳</span>
            </span>
          </footer>
        </div>
      </div>
    </main>
  );
}
