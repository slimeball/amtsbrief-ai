import { Inject, Injectable } from "@nestjs/common";
import type { Env } from "../config/env.js";
import { APP_ENV } from "../config/tokens.js";
import {
  LlmProvider,
  type LlmRequest,
  type LlmResponse,
  LlmUnavailableError,
} from "./llm-provider.js";

type Fetch = typeof fetch;
interface ChatCompletion {
  model?: string;
  choices?: { message?: { content?: string | null } }[];
}

/**
 * Chat Completions adapter for any OpenAI-compatible endpoint: OpenAI, Azure OpenAI (EU regions,
 * v1 API with `api-key` header), Mistral (EU). Selected by LLM_PROVIDER; configured by LLM_BASE_URL,
 * LLM_MODEL and LLM_API_KEY. Prompts contain only PII-masked text.
 */
@Injectable()
export class OpenAiCompatibleLlmProvider extends LlmProvider {
  readonly name: string;

  constructor(
    @Inject(APP_ENV) private readonly env: Env,
    private readonly fetchImpl: Fetch = globalThis.fetch,
  ) {
    super();
    this.name = env.LLM_PROVIDER;
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const url = `${this.env.LLM_BASE_URL!.replace(/\/+$/, "")}/chat/completions`;
    const strict = this.env.LLM_RESPONSE_FORMAT === "json_schema";
    const messages = [
      {
        role: "system",
        content: strict
          ? req.system
          : `${req.system}\n\nRespond with JSON matching this JSON Schema:\n${JSON.stringify(req.jsonSchema)}`,
      },
      { role: "user", content: req.user },
      ...(req.repair
        ? [
            { role: "assistant", content: req.repair.previousOutput },
            {
              role: "user",
              content: `Your JSON was invalid:\n- ${req.repair.errors.join("\n- ")}\nReturn the corrected JSON only.`,
            },
          ]
        : []),
    ];
    const body = {
      model: this.env.LLM_MODEL,
      temperature: 0,
      messages,
      response_format: strict
        ? {
            type: "json_schema",
            json_schema: { name: req.schemaName, strict: true, schema: req.jsonSchema },
          }
        : { type: "json_object" },
    };

    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...this.authHeader() },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.env.LLM_TIMEOUT_MS),
      });
    } catch (e) {
      throw new LlmUnavailableError(`LLM request failed: ${(e as Error).name}`);
    }
    if (!res.ok) {
      // Don't include the response body: providers may echo the prompt (letter content) back.
      throw new LlmUnavailableError(`LLM responded with HTTP ${res.status}`);
    }
    const json = (await res.json()) as ChatCompletion;
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new LlmUnavailableError("LLM returned no content");
    return { content, model: json.model ?? this.env.LLM_MODEL! };
  }

  private authHeader(): Record<string, string> {
    const key = this.env.LLM_API_KEY!;
    return this.env.LLM_PROVIDER === "azure-openai"
      ? { "api-key": key }
      : { authorization: `Bearer ${key}` };
  }
}
