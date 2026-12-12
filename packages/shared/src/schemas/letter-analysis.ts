import { z } from "zod";
import { IsoDate, LetterCategory, SCHEMA_VERSION, SourceQuote, Urgency } from "./common.js";

export const Deadline = z.object({
  date: IsoDate,
  description: z.string().min(1).max(200).describe("What must be done by this date, in English"),
  isLegalDeadline: z.boolean().describe("true for Frist / Widerspruchsfrist, false for soft dates"),
  sourceQuote: SourceQuote,
});

export const Amount = z.object({
  amountCents: z.number().int().nonnegative(),
  currency: z.literal("EUR"),
  description: z.string().min(1).max(200),
  direction: z.enum(["TO_PAY", "TO_RECEIVE", "INFORMATIONAL"]),
  sourceQuote: SourceQuote,
});

export const ActionItem = z.object({
  title: z.string().min(1).max(120),
  dueDate: IsoDate.nullable(),
  required: z.boolean(),
});

export const AnalysisWarning = z.enum([
  "LOW_OCR_CONFIDENCE",
  "MULTIPLE_LETTERS_DETECTED",
  "NOT_AN_OFFICIAL_LETTER",
  "PAGES_POSSIBLY_MISSING",
]);

/** Language-neutral structured extraction. Produced once per letter. */
export const LetterAnalysisSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  sender: z.object({
    name: z.string().min(1).max(200),
    category: LetterCategory,
  }),
  letterDate: IsoDate.nullable(),
  referenceNumbers: z
    .array(z.object({ label: z.string().max(60), value: z.string().max(80) }))
    .max(10),
  subjectDe: z.string().max(300).describe("Original German subject line (Betreff)"),
  deadlines: z.array(Deadline).max(10),
  amounts: z.array(Amount).max(10),
  urgency: Urgency,
  urgencyReason: z.string().max(300),
  actionItems: z.array(ActionItem).max(10),
  warnings: z.array(AnalysisWarning),
});
export type LetterAnalysis = z.infer<typeof LetterAnalysisSchema>;
