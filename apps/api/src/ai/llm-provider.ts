export interface LlmRequest {
  /** Name of the JSON Schema ("LetterAnalysis" | "LetterExplanation"). */
  schemaName: "LetterAnalysis" | "LetterExplanation";
  jsonSchema: Record<string, unknown>;
  system: string;
  user: string;
  /** Previous invalid output and validation errors when this is the repair attempt. */
  repair?: { previousOutput: string; errors: string[] };
  /** The (masked) letter text the prompt is about; used by the mock provider to pick a fixture. */
  letterText: string;
  language?: "en" | "zh" | "de_simple";
}

export interface LlmResponse {
  /** Raw model output, expected to be JSON. Validated by the caller. */
  content: string;
  model: string;
}

/** Port for structured-output LLM calls. Implementations: OpenAI-compatible HTTP, deterministic mock. */
export abstract class LlmProvider {
  abstract readonly name: string;
  abstract complete(req: LlmRequest): Promise<LlmResponse>;
}

/** Thrown for transport/provider failures (retryable), as opposed to invalid model output. */
export class LlmUnavailableError extends Error {
  override readonly name = "LlmUnavailableError";
}
