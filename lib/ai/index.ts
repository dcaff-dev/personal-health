
// lib/ai/index.ts

export { runAI, getAIProviderId } from "./service";

export { secretary } from "./roles/secretary";
export { analyst } from "./roles/analyst";
export { interpreter } from "./roles/interpreter";

export { AIError } from "./errors";

export type {
  AIRole,
  AITask,
  AIRequest,
  AIResponse,
  AIProvider,
  AIServiceResult,
} from "./types";
