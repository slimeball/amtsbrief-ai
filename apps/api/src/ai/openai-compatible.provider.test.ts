import { describe, expect, it, vi } from "vitest";
import { parseEnv } from "../config/env.js";
import { OpenAiCompatibleLlmProvider } from "./openai-compatible.provider.js";
import { LlmUnavailableError } from "./llm-provider.js";

const env = (provider: string) =>
  parseEnv({
    DATABASE_URL: "postgresql://u:p@localhost/db",
    S3_BUCKET: "bucket",
    S3_ACCESS_KEY_ID: "a",
    S3_SECRET_ACCESS_KEY: "b",
    JWT_SECRET: "x".repeat(32),
    LLM_PROVIDER: provider,
    LLM_BASE_URL: "https://llm.example/v1/",
    LLM_MODEL: "small-model",
    LLM_API_KEY: "secret-key",
  });

const req = {
  schemaName: "LetterAnalysis" as const,
  jsonSchema: { type: "object" },
  system: "sys",
  user: "usr",
  letterText: "t",
};
const ok = () =>
  new Response(
    JSON.stringify({ model: "small-model-2026", choices: [{ message: { content: "{}" } }] }),
    { status: 200 },
  );

describe("OpenAiCompatibleLlmProvider", () => {
  it("posts a strict json_schema request with bearer auth", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(ok());
    const res = await new OpenAiCompatibleLlmProvider(env("mistral"), fetchMock).complete(req);
    expect(res).toEqual({ content: "{}", model: "small-model-2026" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://llm.example/v1/chat/completions");
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer secret-key");
    const body = JSON.parse(init!.body as string);
    expect(body.temperature).toBe(0);
    expect(body.response_format.json_schema).toMatchObject({
      name: "LetterAnalysis",
      strict: true,
    });
  });

  it("uses the api-key header for Azure OpenAI", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(ok());
    await new OpenAiCompatibleLlmProvider(env("azure-openai"), fetchMock).complete(req);
    expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>)["api-key"]).toBe(
      "secret-key",
    );
  });

  it("sends the previous output and errors on a repair attempt", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(ok());
    await new OpenAiCompatibleLlmProvider(env("openai"), fetchMock).complete({
      ...req,
      repair: { previousOutput: "{bad", errors: ["urgency: Required"] },
    });
    const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(body.messages).toHaveLength(4);
    expect(body.messages[3].content).toContain("urgency: Required");
  });

  it("maps HTTP errors to LlmUnavailableError without leaking the body", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("echo of letter text", { status: 500 }));
    const p = new OpenAiCompatibleLlmProvider(env("openai"), fetchMock).complete(req);
    await expect(p).rejects.toBeInstanceOf(LlmUnavailableError);
    await expect(p).rejects.not.toThrow(/echo/);
  });
});
