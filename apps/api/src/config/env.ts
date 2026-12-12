import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

/**
 * All runtime configuration, validated once at boot. The process refuses to start with an
 * invalid or incomplete environment instead of failing later at the first request.
 */
export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    TRUST_PROXY: bool.default("false"),
    CORS_ORIGIN: z.string().default("http://localhost:3000"),

    DATABASE_URL: z.string().url(),
    REDIS_URL: z.string().url().default("redis://localhost:6379"),

    S3_ENDPOINT: z.string().url().optional(),
    S3_PUBLIC_ENDPOINT: z.string().url().optional(),
    S3_REGION: z.string().default("eu-central-1"),
    S3_BUCKET: z.string().min(3),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    S3_FORCE_PATH_STYLE: bool.default("true"),

    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
    COOKIE_SECURE: bool.default("true"),

    OCR_PROVIDER: z.enum(["mock", "tesseract"]).default("mock"),
    /** Optional local directory or URL with deu.traineddata (otherwise tesseract.js downloads it once). */
    TESSERACT_LANG_PATH: z.string().optional(),

    LLM_PROVIDER: z.enum(["mock", "openai"]).default("mock"),
    /** OpenAI-compatible base URL, e.g. https://api.mistral.ai/v1 or https://<res>.openai.azure.com/openai/v1 */
    LLM_BASE_URL: z.string().url().optional(),
    LLM_MODEL: z.string().optional(),
    LLM_API_KEY: z.string().optional(),
    /** "bearer" sends Authorization: Bearer <key>; "api-key" sends api-key: <key> (Azure OpenAI). */
    LLM_AUTH_HEADER: z.enum(["bearer", "api-key"]).default("bearer"),
    /** json_schema = strict structured output; json_object = JSON mode + schema in the prompt. */
    LLM_RESPONSE_FORMAT: z.enum(["json_schema", "json_object"]).default("json_schema"),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  })
  .superRefine((env, ctx) => {
    if (env.LLM_PROVIDER === "openai") {
      for (const key of ["LLM_BASE_URL", "LLM_MODEL", "LLM_API_KEY"] as const) {
        if (!env[key]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `required when LLM_PROVIDER=openai` });
      }
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Treats empty strings as unset, so `LLM_API_KEY=` in a .env file behaves like an absent key. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== undefined && v.trim() !== "").map(([k, v]) => [k, v!.trim()]),
  );
  const result = EnvSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  return result.data;
}
