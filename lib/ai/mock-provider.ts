
// lib/ai/mock-provider.ts

import type {
  AIProvider,
  AIRequest,
  AIResponse,
} from "./types";

export class MockAIProvider implements AIProvider {
  readonly id = "mock";

  async generate(request: AIRequest): Promise<AIResponse> {
    const input = request.input.trim();

    if (!input) {
      throw new Error("AI input cannot be empty.");
    }

    let text: string;

    switch (request.task) {
      case "extract_submission":
        text =
          "Mock Secretary response. No records were created. " +
          "Use the existing local extraction pipeline for actual extraction.";
        break;

      case "analyze_history":
        text =
          "Mock Analyst response. No health-history analysis was performed. " +
          "Connect verified record retrieval before producing conclusions.";
        break;

      case "interpret_records":
        text =
          "Mock Interpreter response. No record interpretation was performed.";
        break;

      default:
        text = "Unsupported mock task.";
    }

    return {
      role: request.role,
      task: request.task,
      text,
      provider: this.id,
      mock: true,
      warnings: [
        "This is a development-only mock response.",
        "It must not be treated as a real extraction or health analysis.",
      ],
    };
  }
}
