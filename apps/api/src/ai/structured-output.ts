import type { ZodType, ZodTypeDef } from "zod";
import type { LlmProvider, LlmRequest } from "./llm-provider.js";

export class InvalidLlmOutputError extends Error {
  override readonly name = "InvalidLlmOutputError";
  constructor(readonly errors: string[]) {
    super(`LLM output failed validation after repair: ${errors.slice(0, 5).join("; ")}`);
  }
}

export interface StructuredResult<T> {
  data: T;
  model: string;
  repaired: boolean;
}

/**
 * Calls the LLM, validates the JSON against the shared zod schema plus extra domain checks,
 * and makes exactly one repair attempt with the errors fed back (AC4.1).
 */
export async function completeStructured<T>(
  llm: LlmProvider,
  req: Omit<LlmRequest, "repair">,
  schema: ZodType<T, ZodTypeDef, unknown>,
  extraChecks: (data: T) => string[] = () => [],
): Promise<StructuredResult<T>> {
  let repair: LlmRequest["repair"];
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await llm.complete({ ...req, ...(repair ? { repair } : {}) });
    const errors = validate(res.content, schema, extraChecks);
    if (errors.ok) return { data: errors.data, model: res.model, repaired: attempt > 0 };
    repair = { previousOutput: res.content.slice(0, 20_000), errors: errors.errors };
  }
  throw new InvalidLlmOutputError(repair?.errors ?? []);
}

function validate<T>(
  content: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  extraChecks: (data: T) => string[],
): { ok: true; data: T } | { ok: false; errors: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    return { ok: false, errors: ["Output is not valid JSON"] };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const extra = extraChecks(parsed.data);
  return extra.length ? { ok: false, errors: extra } : { ok: true, data: parsed.data };
}
