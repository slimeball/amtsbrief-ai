import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
export const API_URL = (process.env.E2E_API_URL ?? "http://localhost:4000/api/v1").replace(/\/+$/, "");

/** True once web + api are running with mock providers. Specs use it to switch from fixme to live. */
export const APP_READY = process.env.E2E_APP_READY === "1";

export const NOT_READY_REASON =
  "Needs running apps/web + apps/api (mock OCR/LLM providers). Set E2E_APP_READY=1 once both exist and the selectors in docs/testing.md are implemented.";

/**
 * Fabricated sample letter. brief-pm owns samples/; until a file exists this path is a placeholder.
 * Override with E2E_SAMPLE_LETTER. Must contain NO real personal data.
 */
export const SAMPLE_LETTER = resolve(
  process.env.E2E_SAMPLE_LETTER ?? new URL("../../../samples/finanzamt-fabricated-01.pdf", import.meta.url).pathname,
);
export const SAMPLE_LETTER_EXISTS = existsSync(SAMPLE_LETTER);
export const SAMPLE_MISSING_REASON =
  "Fabricated sample letter not found (placeholder samples/finanzamt-fabricated-01.pdf, owned by brief-pm). Set E2E_SAMPLE_LETTER or add the file.";

/** Unique, obviously fake credentials per test run. */
export function freshUser() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return { email: `e2e-${id}@example.test`, password: `Fake-Passw0rd-${id}` };
}
