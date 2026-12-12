import { z } from "zod";
import { ExplainLang, SCHEMA_VERSION } from "./common.js";

/** Human-friendly explanation in one target language. One row per (letter, language). */
export const LetterExplanationSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  language: ExplainLang,
  summary: z.string().min(1).max(800).describe("2–4 sentences: who wrote, why, what it means"),
  whatYouNeedToDo: z.array(z.string().min(1).max(300)).max(10),
  consequencesIfIgnored: z.string().max(500).nullable(),
  glossary: z
    .array(z.object({ termDe: z.string().max(80), explanation: z.string().max(300) }))
    .max(15)
    .describe("Bureaucratic German terms from the letter, explained"),
});
export type LetterExplanation = z.infer<typeof LetterExplanationSchema>;
