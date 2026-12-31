
// lib/ai/roles/analyst.ts

import { runAI } from "../service";

import type { AIServiceResult } from "../types";

export const analyst = {
  id: "analyst" as const,

  async analyze(
    input: string,
  ): Promise<AIServiceResult> {
    return runAI({
      role: "analyst",
      task: "analyze_history",
      input,
    });
  },
};
