import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.js";

const minimal = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  S3_BUCKET: "letters",
  S3_ACCESS_KEY_ID: "key",
  S3_SECRET_ACCESS_KEY: "secret",
  JWT_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("applies safe defaults (mock providers, secure cookies)", () => {
    const env = parseEnv(minimal);
    expect(env.OCR_PROVIDER).toBe("mock");
    expect(env.LLM_PROVIDER).toBe("mock");
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.PORT).toBe(4000);
  });

  it("rejects a short JWT secret", () => {
    expect(() => parseEnv({ ...minimal, JWT_SECRET: "short" })).toThrow(/JWT_SECRET/);
  });

  it("requires base URL, model and key for the real LLM provider", () => {
    expect(() => parseEnv({ ...minimal, LLM_PROVIDER: "openai", LLM_API_KEY: "" })).toThrow(/LLM_BASE_URL/);
    const env = parseEnv({
      ...minimal,
      LLM_PROVIDER: "openai",
      LLM_BASE_URL: "https://api.mistral.ai/v1",
      LLM_MODEL: "mistral-small-latest",
      LLM_API_KEY: "k",
    });
    expect(env.LLM_MODEL).toBe("mistral-small-latest");
  });

  it("parses boolean flags", () => {
    expect(parseEnv({ ...minimal, COOKIE_SECURE: "false" }).COOKIE_SECURE).toBe(false);
  });
});
