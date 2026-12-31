
import { MockAIProvider } from "./mock-provider";
import type {
  AIProvider,
  AIRequest,
  AIResponse,
  AIServiceResult,
} from "./types";
import { AIError } from "./errors";

const provider: AIProvider = new MockAIProvider();

const validRoles = ["secretary", "analyst", "interpreter"] as const;
const validTasks = [
  "extract_submission",
  "analyze_history",
  "interpret_records",
] as const;

function validateRequest(request: AIRequest): void {
  if (!request || typeof request !== "object") {
    throw new AIError("INVALID_REQUEST", "An AI request is required.");
  }

  if (typeof request.input !== "string" || !request.input.trim()) {
    throw new AIError("INVALID_REQUEST", "AI input cannot be empty.");
  }

  if (!validRoles.includes(request.role)) {
    throw new AIError("INVALID_REQUEST", "Invalid AI role.");
  }

  if (!validTasks.includes(request.task)) {
    throw new AIError("INVALID_REQUEST", "Invalid AI task.");
  }

  const expectedRole = {
    extract_submission: "secretary",
    analyze_history: "analyst",
    interpret_records: "interpreter",
  }[request.task];

  if (request.role !== expectedRole) {
    throw new AIError(
      "INVALID_REQUEST",
      "The selected AI role does not match the requested task."
    );
  }
}

function validateResponse(response: AIResponse): void {
  if (
    !response ||
    typeof response.text !== "string" ||
    typeof response.provider !== "string" ||
    !Array.isArray(response.warnings)
  ) {
    throw new AIError(
      "INVALID_RESPONSE",
      "The AI provider returned an invalid response."
    );
  }
}

export async function runAI(
  request: AIRequest
): Promise<AIServiceResult> {
  try {
    validateRequest(request);

    const response = await provider.generate(request);
    validateResponse(response);

    return {
      success: true,
      response,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "An unexpected AI service error occurred.",
    };
  }
}

export function getAIProviderId(): string {
  return provider.id;
}
