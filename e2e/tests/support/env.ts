import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
export const API_URL = (process.env.E2E_API_URL ?? "http://localhost:4000/api/v1").replace(
  /\/+$/,
  "",
);
/** API origin without the /api/v1 prefix; /health is served at the root (docs/api.md). */
export const API_ORIGIN = new URL(API_URL).origin;

/** True once web + api are running with mock providers. Specs use it to switch from fixme to live. */
export const APP_READY = process.env.E2E_APP_READY === "1";

export const NOT_READY_REASON =
  "Needs running apps/web + apps/api (mock OCR/LLM providers). Set E2E_APP_READY=1 once both exist and the selectors in docs/testing.md are implemented.";

/**
 * Fabricated sample letter (owner: brief-qa, see samples/README.md). Override with E2E_SAMPLE_LETTER.
 * Contains NO real personal data.
 */
export const SAMPLE_LETTER = resolve(
  process.env.E2E_SAMPLE_LETTER ??
    new URL("../../../samples/finanzamt-fabricated-01.pdf", import.meta.url).pathname,
);
/** Ground truth for SAMPLE_LETTER: the expected LetterAnalysis (validated in samples/test). */
export const SAMPLE_EXPECTED = SAMPLE_LETTER.replace(/\.(pdf|png|jpe?g)$/i, ".expected.json");
export const SAMPLE_LETTER_EXISTS = existsSync(SAMPLE_LETTER) && existsSync(SAMPLE_EXPECTED);
export const SAMPLE_MISSING_REASON =
  "Fabricated sample letter or its .expected.json not found (samples/finanzamt-fabricated-01.*, see samples/README.md). Set E2E_SAMPLE_LETTER or run samples/scripts/generate.py.";

/** Unique, obviously fake credentials per test run. */
export function freshUser() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return { email: `e2e-${id}@example.test`, password: `Fake-Passw0rd-${id}` };
}
