import assert from "node:assert/strict";
import { extractionProvider } from "../lib/processing/extraction-provider";

async function main() {
  const examples = [
    {
      name: "Jumping and mobility",
      text: "Yesterday I jumped up and down 5 times, then spent 20 minutes stretching.",
      expected: ["jumping", "mobility"],
    },
    {
      name: "Sprint session, jumps, and incomplete sleep",
      text: "Yesterday I had a training session with 6 runs of 30 meters and 5 jumps. I also slept around",
      expected: ["sprinting", "jumping", "sleep_duration"],
    },
    {
      name: "Running, sleep, and fatigue",
      text: "Yesterday I went for a run, covering 5 km. I slept for 8 hours. My legs felt tired afterwards.",
      expected: ["running", "sleep_duration", "fatigue"],
    },
  ];

  for (const example of examples) {
    const result = await extractionProvider.extract({
      originalText: example.text,
      submittedAt: "2026-12-30T12:00:00-05:00",
      timezone: "America/New_York",
    });

    const actual = result.candidates.map(
      (candidate) => candidate.classification?.subcategory ?? "unclassified",
    );

    assert.deepEqual(actual, example.expected, `${example.name}: categories`);

    for (const candidate of result.candidates) {
      assert.equal(
        candidate.occurred_on,
        "2026-12-29",
        `${example.name}: date`,
      );
    }

    if (example.name === "Sprint session, jumps, and incomplete sleep") {
      const incompleteSleep = result.candidates[2];

      assert.equal(incompleteSleep.ready_for_review, false);
      assert.ok(incompleteSleep.issues.length > 0);
    } else {
      assert.ok(
        result.candidates.every((candidate) => candidate.ready_for_review),
        `${example.name}: candidates should be ready`,
      );
    }

    console.log(`PASS: ${example.name}`);
  }

  console.log("\nAll extraction regression tests passed.");
}

main().catch((error) => {
  console.error("\nExtraction tests failed:");
  console.error(error);
  process.exitCode = 1;
});