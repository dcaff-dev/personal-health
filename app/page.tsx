
"use client";

import { useState } from "react";

type Tab = "Overview" | "Activity" | "Nutrition" | "Recovery" | "AI / Input";

const tabs: { name: Tab; icon: string }[] = [
  { name: "Overview", icon: "◫" },
  { name: "Activity", icon: "↗" },
  { name: "Nutrition", icon: "◉" },
  { name: "Recovery", icon: "☾" },
  { name: "AI / Input", icon: "✳" },
];

const categories = [
  { name: "Sleep", score: 86, detail: "Duration and timing", color: "blue" },
  { name: "Sleep consistency", score: 78, detail: "Recent sleep schedule", color: "purple" },
  { name: "Exercise alignment", score: 91, detail: "Activity relative to goals", color: "orange" },
  { name: "Activity level", score: 82, detail: "Movement and training", color: "green" },
  { name: "Recovery", score: 84, detail: "Readiness and recovery context", color: "red" },
  { name: "Nutrition", score: 79, detail: "Food quality and coverage", color: "yellow" },
];

const sleepData = [
  { day: "M", start: 22.5, end: 6.8, hours: "8h 18m" },
  { day: "T", start: 23.2, end: 7.1, hours: "7h 54m" },
  { day: "W", start: 22.8, end: 7.4, hours: "8h 36m" },
  { day: "T", start: 23.8, end: 6.6, hours: "6h 48m" },
  { day: "F", start: 22.2, end: 7.2, hours: "9h" },
  { day: "S", start: 23.4, end: 8.1, hours: "8h 42m" },
  { day: "S", start: 22.9, end: 7.0, hours: "8h 06m" },
];

const pageCopy: Record<Tab, { eyebrow: string; title: string; description: string }> = {
  Overview: {
    eyebrow: "YOUR PERSONAL DASHBOARD",
    title: "The bigger picture.",
    description: "Your well-being, connected. See how the different pieces fit together.",
  },
  Activity: {
    eyebrow: "MOVEMENT & PERFORMANCE",
    title: "Activity.",
    description: "Training, everyday movement, and performance in one place.",
  },
  Nutrition: {
    eyebrow: "FOOD & FUEL",
    title: "Nutrition.",
    description: "Meals, nutrients, hydration, and the patterns behind them.",
  },
  Recovery: {
    eyebrow: "SLEEP & READINESS",
    title: "Recovery.",
    description: "Sleep, stress, soreness, and the context around how you feel.",
  },
  "AI / Input": {
    eyebrow: "YOUR DIGITAL SECRETARY",
    title: "Let's get it logged.",
    description: "Drop in a note, workout, meal, screenshot description, or anything else worth tracking.",
  },
};

function SectionHeading({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
      </div>
      {action && <button className="text-button">{action} <span>↗</span></button>}
    </div>
  );
}

function ScoreRing({
  score,
  color = "blue",
  size = "large",
}: {
  score: number;
  color?: string;
  size?: "large" | "small";
}) {
  return (
    <div
      className={`score-ring ${color} ${size}`}
      style={{ "--score": `${score * 3.6}deg` } as React.CSSProperties}
    >
      <div className="score-ring-inner">
        <strong>{score}</strong>
        <span>/ 100</span>
      </div>
    </div>
  );
}

function ScoreCard({
  name,
  score,
  detail,
  color,
}: {
  name: string;
  score: number;
  detail: string;
  color: string;
}) {
  return (
    <div className="score-card">
      <div className="score-card-top">
        <span className={`score-dot ${color}`} />
        <span className="score-card-name">{name}</span>
        <span className="score-number">{score}</span>
      </div>
      <div className="score-track">
        <div className={`score-fill ${color}`} style={{ width: `${score}%` }} />
      </div>
      <p>{detail}</p>
    </div>
  );
}

function SleepChart() {
  return (
    <div className="sleep-chart">
      <div className="chart-y-labels">
        <span>10 PM</span>
        <span>12 AM</span>
        <span>2 AM</span>
        <span>4 AM</span>
        <span>6 AM</span>
        <span>8 AM</span>
      </div>
      <div className="chart-main">
        <div className="chart-grid">
          {Array.from({ length: 6 }).map((_, index) => (
            <div className="chart-grid-line" key={index} />
          ))}
        </div>
        <div className="sleep-bars">
          {sleepData.map((item, index) => {
            const top = ((item.start - 22) / 10) * 100;
            const duration =
              ((item.end + (item.end < item.start ? 24 : 0) - item.start) / 10) * 100;

            return (
              <div className="sleep-day" key={index}>
                <div
                  className="sleep-bar"
                  style={{
                    top: `${Math.max(0, top)}%`,
                    height: `${Math.min(100 - top, duration)}%`,
                  }}
                  title={`${item.hours} of sleep`}
                />
                <span className="sleep-day-label">{item.day}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function OverviewPage() {
  return (
    <>
      <section className="hero-grid">
        <div className="card daily-card">
          <div className="daily-card-heading">
            <div>
              <div className="eyebrow">TODAY'S SNAPSHOT</div>
              <h2>Daily grade</h2>
            </div>
            <span className="live-pill"><span /> DEMO</span>
          </div>
          <div className="daily-grade-content">
            <ScoreRing score={84} />
            <div className="daily-grade-copy">
              <div className="grade-label">A solid day</div>
              <p>A balanced snapshot across activity, sleep, nutrition, and recovery.</p>
              <div className="grade-comparison"><span>↗</span> Example weekly context</div>
            </div>
          </div>
          <div className="daily-card-footer">
            <span>Updated as new information is logged</span>
            <span className="footer-spark">✳</span>
          </div>
        </div>

        <div className="card insight-card">
          <div className="card-icon orange-icon">✳</div>
          <div className="eyebrow">AI OBSERVATION</div>
          <h3>Context is everything.</h3>
          <p>
            A training session doesn't exist in isolation. Sleep, recent workload,
            nutrition, and recovery all help explain what the numbers mean.
          </p>
          <div className="insight-footer">
            <span className="insight-tag">Example insight</span>
            <span>→</span>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <SectionHeading eyebrow="THE BREAKDOWN" title="Your category scores" action="View details" />
        <div className="score-grid">
          {categories.map((category) => (
            <ScoreCard key={category.name} {...category} />
          ))}
        </div>
        <p className="section-note">
          Illustrative scores only. Actual scoring will be based on recorded data,
          goals, trends, and data confidence.
        </p>
      </section>

      <section className="lower-grid">
        <div className="card sleep-card">
          <SectionHeading eyebrow="THE LAST 7 DAYS" title="Sleep rhythm" action="Full history" />
          <div className="sleep-summary">
            <div>
              <strong>8h 12m</strong>
              <span>Average duration</span>
            </div>
            <div className="sleep-summary-side">
              <span className="trend-up">↗ Example trend</span>
              <span>Across 7 nights</span>
            </div>
          </div>
          <SleepChart />
          <div className="chart-legend">
            <span className="legend-dot" /> Sleep window
            <span className="legend-caption">Illustrative data</span>
          </div>
        </div>

        <div className="card observations-card">
          <SectionHeading eyebrow="THE CONNECTED VIEW" title="Worth noticing" />
          <div className="observation">
            <span className="observation-icon blue-icon">☾</span>
            <div>
              <strong>Sleep timing matters</strong>
              <p>Duration and consistency are tracked separately.</p>
            </div>
          </div>
          <div className="observation">
            <span className="observation-icon orange-icon">↗</span>
            <div>
              <strong>Training needs context</strong>
              <p>Recent sessions help interpret performance and recovery.</p>
            </div>
          </div>
          <div className="observation">
            <span className="observation-icon green-icon">◉</span>
            <div>
              <strong>Missing data isn't failure</strong>
              <p>Unknown information won't automatically count against a score.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function EmptyModule({
  tab,
}: {
  tab: Exclude<Tab, "Overview" | "AI / Input">;
}) {
  const details: Record<
    typeof tab,
    { icon: string; title: string; text: string; items: string[] }
  > = {
    Activity: {
      icon: "↗",
      title: "Your activity timeline is taking shape.",
      text: "This space will bring structured training and everyday movement together.",
      items: ["Strength training", "Sprints and performance", "Skiing and other sports", "General movement"],
    },
    Nutrition: {
      icon: "◉",
      title: "A clearer picture of nutrition.",
      text: "Meals and nutrients will be organized here, with estimates clearly distinguished from measured values.",
      items: ["Meals and snacks", "Macronutrients", "Micronutrients", "Hydration and supplements"],
    },
    Recovery: {
      icon: "☾",
      title: "Recovery deserves its own context.",
      text: "Sleep, soreness, stress, and other recovery signals will live together here.",
      items: ["Sleep history and timing", "Soreness and fatigue", "Stress and mood check-ins", "Recovery trends"],
    },
  };

  const content = details[tab];

  return (
    <div className="module-layout">
      <div className="card module-intro">
        <div className="module-icon">{content.icon}</div>
        <div className="eyebrow">COMING TO LIFE</div>
        <h2>{content.title}</h2>
        <p>{content.text}</p>
        <span className="module-status">Foundation being built</span>
      </div>
      <div className="card module-list">
        <div className="eyebrow">WHAT BELONGS HERE</div>
        {content.items.map((item, index) => (
          <div className="module-list-item" key={item}>
            <span className="module-list-number">0{index + 1}</span>
            <strong>{item}</strong>
            <span className="module-list-arrow">↗</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function InputPage() {
  const [entry, setEntry] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const originalText = entry.trim();

    if (!originalText || isSaving) return;

    setIsSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ originalText }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not save this submission.");
      }

      setEntry("");
      setSavedCount((count) => count + 1);
      setMessage(
        "Saved securely. Your original submission is preserved and ready for processing."
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving. Your text is still in the box."
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="input-layout">
      <div className="card input-main">
        <div className="eyebrow">QUICK CAPTURE</div>
        <h2>What's worth logging?</h2>
        <p>
          Write naturally. Your original submission will be saved privately
          before any processing happens.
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
            }}
            placeholder="Example: Slept from 10:45 pm to 7:15 am. Had breakfast, then went for a bike ride..."
            rows={7}
          />

          <div className="input-form-footer">
            <span>Original text preserved · {savedCount} saved this session</span>
            <button
              className="primary-button"
              type="submit"
              disabled={!entry.trim() || isSaving}
            >
              {isSaving ? "Saving..." : "Save entry"} <span>↗</span>
            </button>
          </div>
        </form>

        {message && (
          <div className="form-message" role="status" aria-live="polite">
            {message}
          </div>
        )}
      </div>

      <div className="input-side">
        <div className="card input-side-card">
          <div className="card-icon blue-icon">✳</div>
          <h3>One inbox. Many data types.</h3>
          <p>
            Workouts, meals, sleep, recovery notes, performance results, and
            general context can all start here.
          </p>
        </div>

        <div className="card input-side-card">
          <div className="eyebrow">HOW PROCESSING WILL WORK</div>
          <div className="process-step">
            <span>01</span>
            <div>
              <strong>Capture</strong>
              <p>Your original submission is preserved.</p>
            </div>
          </div>
          <div className="process-step">
            <span>02</span>
            <div>
              <strong>Organize</strong>
              <p>Clear details are filed into structured records.</p>
            </div>
          </div>
          <div className="process-step">
            <span>03</span>
            <div>
              <strong>Review</strong>
              <p>Ambiguous details are flagged for confirmation.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const copy = pageCopy[activeTab];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">p<span>.</span></div>
          <div className="brand-name">personal<span>tracker</span></div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="nav-list" aria-label="Main navigation">
          {tabs.map((tab) => (
            <button
              className={`nav-item ${activeTab === tab.name ? "active" : ""}`}
              key={tab.name}
              onClick={() => setActiveTab(tab.name)}
            >
              <span className="nav-icon">{tab.icon}</span>
              <span>{tab.name}</span>
              {activeTab === tab.name && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-indicator"><span /> PRIVATE WORKSPACE</div>
          <div className="sidebar-version">PERSONAL TRACKER <span>·</span> v0.1</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {activeTab}</div>
          <div className="topbar-right">
            <span className="today-label">YOUR PERSONAL OVERVIEW</span>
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
            <div className="date-chip"><span>◷</span> Today <span className="date-chevron">⌄</span></div>
          </div>

          <div className="demo-banner">
            <span className="demo-banner-icon">i</span>
            <span>
              <strong>Preview mode:</strong> This screen uses illustrative sample
              data. No personal records have been entered or saved.
            </span>
          </div>

          {activeTab === "Overview" && <OverviewPage />}

          {(activeTab === "Activity" ||
            activeTab === "Nutrition" ||
            activeTab === "Recovery") && (
            <EmptyModule tab={activeTab} />
          )}

          {activeTab === "AI / Input" && <InputPage />}

          <footer className="page-footer">
            <span>PERSONAL TRACKER</span>
            <span>
              Built around context, not isolated numbers. <span className="footer-spark">✳</span>
            </span>
          </footer>
        </div>
      </div>
    </main>
  );
}
