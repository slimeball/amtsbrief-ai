import { z } from "zod";

export const SCHEMA_VERSION = "1.0" as const;

export const ExplainLang = z.enum(["en", "zh", "de_simple"]);
export type ExplainLang = z.infer<typeof ExplainLang>;

export const UiLocale = z.enum(["en", "zh", "de"]);
export type UiLocale = z.infer<typeof UiLocale>;

export const Urgency = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export type Urgency = z.infer<typeof Urgency>;

export const LetterStatus = z.enum(["UPLOADED", "OCR_PROCESSING", "ANALYZING", "READY", "FAILED"]);
export type LetterStatus = z.infer<typeof LetterStatus>;

/** Machine-readable reason stored in Letter.failureReason when status = FAILED. */
export const FailureReason = z.enum(["OCR_FAILED", "ANALYSIS_FAILED", "ANALYSIS_INVALID_OUTPUT"]);
export type FailureReason = z.infer<typeof FailureReason>;

export const LetterCategory = z.enum([
  "TAX", // Finanzamt
  "RESIDENCE", // Ausländerbehörde
  "HEALTH_INSURANCE",
  "SOCIAL_BENEFITS", // Jobcenter, Familienkasse
  "BROADCAST_FEE", // Rundfunkbeitrag
  "REGISTRATION", // Bürgeramt
  "ENFORCEMENT", // Mahnung, Vollstreckung
  "COURT",
  "OTHER",
]);
export type LetterCategory = z.infer<typeof LetterCategory>;

/** ISO calendar date, e.g. 2026-12-31 */
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

/** Verbatim snippet from the OCR text that justifies an extracted value. */
export const SourceQuote = z.string().min(1).max(300);
