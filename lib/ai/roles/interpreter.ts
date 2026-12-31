
// lib/ai/roles/interpreter.ts

import { runAI } from "../service";

import type { AIServiceResult } from "../types";

export const interpreter = {
  id: "interpreter" as const,

  async interpret(
    input: string,
  ): Promise<AIServiceResult> {
    return runAI({
      role: "interpreter",
      task: "interpret_records",
      input,
    });
  },
};
