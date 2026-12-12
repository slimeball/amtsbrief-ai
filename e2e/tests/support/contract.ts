import type { Page } from "@playwright/test";
import {
  ApiErrorCode,
  ExplainLang,
  LetterStatus,
  UPLOAD_LIMITS,
  type LetterStatus as LetterStatusType,
} from "@amtsbrief/shared";

/**
 * UI contract between e2e and apps/web. Single place to adjust when brief-web's routes/selectors differ.
 * Prefer role/label locators (they double as a11y checks); data-testid only where no accessible name exists.
 * Requested test ids are listed in docs/testing.md ("Selector contract").
 *
 * Domain enums and limits come from @amtsbrief/shared (the source of truth), never hard-coded here.
 */
export { ApiErrorCode, UPLOAD_LIMITS };

/**
 * Alerts inside <main> only: Next.js' route announcer also has role="alert" and would otherwise match
 * (strict-mode violation / false positives).
 */
export const mainAlert = (page: Page) => page.getByRole("main").getByRole("alert");

/** Letter status state machine: UPLOADED -> OCR_PROCESSING -> ANALYZING -> READY | FAILED. */
export const STATUS = LetterStatus.enum;
export const ALL_STATUSES = LetterStatus.options;
/** Statuses in which the client keeps polling GET /letters/:id (every 2 s). */
export const IN_PROGRESS_STATUSES: readonly LetterStatusType[] = ALL_STATUSES.filter(
  (s) => s !== STATUS.READY && s !== STATUS.FAILED,
);
export const TERMINAL_STATUSES = [STATUS.READY, STATUS.FAILED] as const;

export const EXPLAIN_LANGS = ExplainLang.options;

/** Served at the root, outside /api/v1 (docs/api.md). */
export const HEALTH_PATH = "/health";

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
  explanationLang: (lang: ExplainLang) => `explanation-lang-${lang}`,
  explanationBody: "explanation-body",
};

/** A 1x1 PNG, used by API specs that only need a valid image (no OCR content needed with mock provider). */
export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** Builds a minimal, valid PDF with `pages` blank pages (for the TOO_MANY_PAGES check). No content, no PII. */
export function blankPdf(pages: number): Buffer {
  const objs: string[] = [];
  const kids = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(" ");
  objs.push("<< /Type /Catalog /Pages 2 0 R >>");
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`);
  for (let i = 0; i < pages; i++)
    objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>");
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
