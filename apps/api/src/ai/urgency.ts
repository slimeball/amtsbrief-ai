import type { LetterAnalysis, Urgency } from "@amtsbrief/shared";

const RANK: Record<Urgency, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
const maxUrgency = (a: Urgency, b: Urgency): Urgency => (RANK[a] >= RANK[b] ? a : b);

/** Calendar date in Germany (deadlines in letters are German calendar days), as YYYY-MM-DD. */
export function todayInGermany(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
}

const daysBetween = (fromIso: string, toIso: string): number =>
  Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);

export interface UrgencyResult {
  urgency: Urgency;
  /** Nearest upcoming deadline; if all are past, the most recent past one (still relevant: CRITICAL). */
  nextDeadline: string | null;
  /** True when the rules raised the LLM's urgency. */
  raised: boolean;
}

/**
 * Deterministic floor on top of the LLM's judgement (AC4.5). The model may rate higher, never lower:
 * - any deadline already past → CRITICAL
 * - a deadline within 7 days → at least HIGH
 * - category ENFORCEMENT or RESIDENCE with any deadline → at least HIGH
 */
export function applyUrgencyRules(
  analysis: Pick<LetterAnalysis, "urgency" | "deadlines" | "sender">,
  today: string,
): UrgencyResult {
  const dates = analysis.deadlines.map((d) => d.date).sort();
  const upcoming = dates.filter((d) => d >= today);
  const past = dates.filter((d) => d < today);
  const nextDeadline = upcoming[0] ?? past.at(-1) ?? null;

  let floor: Urgency = "LOW";
  if (dates.length > 0 && ["ENFORCEMENT", "RESIDENCE"].includes(analysis.sender.category))
    floor = "HIGH";
  if (upcoming[0] !== undefined && daysBetween(today, upcoming[0]) <= 7) floor = "HIGH";
  if (past.length > 0) floor = "CRITICAL";

  const urgency = maxUrgency(analysis.urgency, floor);
  return { urgency, nextDeadline, raised: urgency !== analysis.urgency };
}
