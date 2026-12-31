
// lib/ai/errors.ts

export type AIErrorCode =
  | "INVALID_REQUEST"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_FAILURE"
  | "INVALID_RESPONSE"
  | "UNSUPPORTED_TASK";

export class AIError extends Error {
  readonly code: AIErrorCode;

  constructor(code: AIErrorCode, message: string) {
    super(message);
    this.name = "AIError";
    this.code = code;
  }
}
