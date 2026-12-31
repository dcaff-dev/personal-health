
// scripts/test-ai-foundation.ts

import assert from "node:assert/strict";

import {
  analyst,
  getAIProviderId,
  interpreter,
  runAI,
  secretary,
} from "../lib/ai";

async function main() {
  assert.equal(getAIProviderId(), "mock");

  const analystResult = await analyst.analyze(
    "Review a hypothetical training history.",
  );

  assert.equal(analystResult.success, true);
  assert.equal(analystResult.response?.role, "analyst");
  assert.equal(analystResult.response?.mock, true);

  const interpreterResult = await interpreter.interpret(
    "Explain a hypothetical activity record.",
  );

  assert.equal(interpreterResult.success, true);
  assert.equal(
    interpreterResult.response?.role,
    "interpreter",
  );

  const invalidResult = await runAI({
    role: "analyst",
    task: "analyze_history",
    input: "   ",
  });

  assert.equal(invalidResult.success, false);

  const mismatchedRole = await runAI({
    role: "secretary",
    task: "analyze_history",
    input: "Test",
  });

  assert.equal(mismatchedRole.success, false);

  assert.equal(typeof secretary.extract, "function");

  console.log("AI foundation tests passed.");
}

main().catch((error) => {
  console.error("AI foundation tests failed:", error);
  process.exitCode = 1;
});
