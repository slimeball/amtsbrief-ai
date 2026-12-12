/**
 * `failureReason` is a free-form string in the shared DTO. apps/api currently writes these codes
 * (processing/processors.ts, analysis.service.ts); anything else is shown generically with the raw
 * text tucked into a <details> element. Local until shared exports a FailureReason enum.
 */
export const KNOWN_FAILURE_REASONS = [
  "OCR_FAILED",
  "ANALYSIS_FAILED",
  "ANALYSIS_INVALID_OUTPUT",
] as const;
export type KnownFailureReason = (typeof KNOWN_FAILURE_REASONS)[number];

export function knownFailureReason(reason: string | null): KnownFailureReason | null {
  return (KNOWN_FAILURE_REASONS as readonly string[]).includes(reason ?? "")
    ? (reason as KnownFailureReason)
    : null;
}
