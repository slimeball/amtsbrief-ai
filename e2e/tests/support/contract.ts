/**
 * UI contract between e2e and apps/web. Single place to adjust when brief-web's routes/selectors differ.
 * Prefer role/label locators (they double as a11y checks); data-testid only where no accessible name exists.
 * Requested test ids are listed in docs/testing.md ("Selector contract").
 */
export const routes = {
  register: "/register",
  login: "/login",
  list: "/letters",
  upload: "/letters/new",
  detail: (id: string) => `/letters/${id}`,
};

export const testIds = {
  letterRow: "letter-row",
  statusBadge: "status-badge",
  urgencyBadge: "urgency-badge",
  deadlineItem: "deadline-item",
  amountItem: "amount-item",
  sourceQuote: "source-quote",
  disclaimer: "disclaimer",
  explanationLang: (lang: "en" | "zh" | "de_simple") => `explanation-lang-${lang}`,
  explanationBody: "explanation-body",
};

/** A 1x1 PNG, used by API specs that only need a valid image (no OCR content needed with mock provider). */
export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
