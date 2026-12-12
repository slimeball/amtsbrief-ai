import type { ExplainLang } from "@amtsbrief/shared";

export const OCR_QUEUE = "ocr";
export const ANALYZE_QUEUE = "analyze";
export const MAINTENANCE_QUEUE = "maintenance";

/** Job payloads carry ids only — never letter content — so Redis holds no personal data. */
export interface OcrJob {
  letterId: string;
  explainLang: ExplainLang;
}
export interface AnalyzeJob {
  letterId: string;
  explainLang?: ExplainLang;
}
export interface ExplainJob {
  letterId: string;
  language: ExplainLang;
}

/** AC3.3: 1 attempt + 3 retries with exponential backoff (5 s, 10 s, 20 s). */
export const PIPELINE_JOB_OPTIONS = {
  attempts: 4,
  backoff: { type: "exponential", delay: 5_000 },
  removeOnComplete: { age: 24 * 3600 },
  removeOnFail: { age: 7 * 24 * 3600 },
} as const;

export const isFinalAttempt = (job: {
  attemptsMade: number;
  opts: { attempts?: number };
}): boolean => job.attemptsMade >= (job.opts.attempts ?? 1);

/** Port used by the HTTP layer and services to schedule pipeline work. */
export abstract class PipelineQueues {
  abstract enqueueOcr(job: OcrJob): Promise<void>;
  abstract enqueueAnalyze(job: AnalyzeJob): Promise<void>;
  /** Idempotent: one pending job per (letter, language). */
  abstract enqueueExplain(job: ExplainJob): Promise<void>;
  abstract ping(): Promise<void>;
  /**
   * Removes this letter's pending ocr/analyze/explain jobs (deterministic ids). Active jobs cannot be
   * removed; workers re-check that the letter still exists before writing. Never throws.
   */
  abstract removeLetterJobs(letterId: string): Promise<void>;
}
