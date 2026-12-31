
// lib/ai/types.ts

import type { JsonValue } from "@/lib/types";

export type AIRole =
  | "secretary"
  | "analyst"
  | "interpreter";

export type AITask =
  | "extract_submission"
  | "analyze_history"
  | "interpret_records";

export interface AIRequest {
  role: AIRole;
  task: AITask;
  input: string;
  context?: Record<string, JsonValue>;
}

export interface AIResponse {
  role: AIRole;
  task: AITask;
  text: string;
  provider: string;
  mock: boolean;
  warnings: string[];
}

export interface AIProvider {
  readonly id: string;

  generate(request: AIRequest): Promise<AIResponse>;
}

export interface AIServiceResult {
  success: boolean;
  response?: AIResponse;
  error?: string;
}
