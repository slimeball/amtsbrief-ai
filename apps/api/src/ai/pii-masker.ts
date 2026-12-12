/**
 * Data minimisation before text leaves our infrastructure (GDPR Art. 5(1)(c), AC4.4).
 * Masks identifiers the LLM does not need to understand a letter. Dates that are not birth dates
 * and money amounts are kept because they are the point of the analysis.
 */
export type PiiKind = "IBAN" | "TAX_ID" | "SV_NUMBER" | "BIRTH_DATE" | "EMAIL" | "PHONE";

/** One masked span: where the placeholder sits in the masked text and what it replaced in the original. */
export interface MaskSpan {
  placeholder: string;
  original: string;
  maskedStart: number;
  originalStart: number;
}

export interface MaskResult {
  text: string;
  /** Counts per kind; safe to log (no content). */
  counts: Partial<Record<PiiKind, number>>;
  /**
   * Placeholder to original value map, in text order. Lives in memory only: never persisted,
   * logged or sent to the LLM. Used to restore quotes that contain placeholders.
   */
  spans: MaskSpan[];
}

interface Rule {
  kind: PiiKind;
  pattern: RegExp;
  /** Builds the replacement; defaults to "[KIND]". Lets a rule keep a label such as "geb. am". */
  replace?: (match: string, ...groups: string[]) => string;
}

const DATE = String.raw`\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}`;

const RULES: Rule[] = [
  // IBAN: country code + 2 check digits + 11–30 alphanumerics, optionally grouped by spaces.
  { kind: "IBAN", pattern: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g },
  { kind: "EMAIL", pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // Sozialversicherungsnummer: 2 digits, 6-digit birth date, initial letter, 3 digits.
  { kind: "SV_NUMBER", pattern: /\b\d{2}\s?\d{6}\s?[A-Z]\s?\d{3}\b/g },
  // Steuer-ID (11 digits, often grouped "12 345 678 901") and labelled Steuernummer like "21/815/08150".
  {
    kind: "TAX_ID",
    pattern:
      /((?:Steuer-?\s?(?:ID|Identifikationsnummer|nummer)|St\.?-?Nr\.?|IdNr\.?)\s*[:.]?\s*)([0-9][0-9 /]{8,16}[0-9])/gi,
    replace: (_m, label) => `${label}[TAX_ID]`,
  },
  { kind: "TAX_ID", pattern: /\b\d{2}\s\d{3}\s\d{3}\s\d{3}\b/g },
  { kind: "TAX_ID", pattern: /\b\d{2,3}\/\d{3,4}\/\d{4,5}\b/g },
  // Birth dates only when labelled, so deadlines and letter dates survive.
  {
    kind: "BIRTH_DATE",
    pattern: new RegExp(
      String.raw`((?:geb\.|geboren(?:\s+am)?|Geburtsdatum|Geb\.-?Datum)\s*(?:am)?\s*[:.]?\s*)(${DATE})`,
      "gi",
    ),
    replace: (_m, label) => `${label}[BIRTH_DATE]`,
  },
  // Phone numbers: +49 / 0 prefix followed by at least 6 digits with common separators.
  {
    kind: "PHONE",
    pattern:
      /(?<![\w/])(?:\+49|0049|0)\s?(?:\(0\)\s?)?\d{2,5}[\s/-]?\d{3,}(?:[\s-]?\d{1,5})?(?![\w/])/g,
  },
];

export function maskPii(input: string): MaskResult {
  const counts: MaskResult["counts"] = {};
  const numbering: Numbering = { byValue: new Map(), next: {} };
  let spans: MaskSpan[] = [];
  let text = input;
  for (const rule of RULES) {
    const previous = spans;
    const next: MaskSpan[] = [];
    let delta = 0; // masked length - input length accumulated so far in this pass
    text = text.replace(rule.pattern, (match: string, ...rest: unknown[]) => {
      const offset = rest[rest.length - 2] as number;
      const groups = rest.slice(0, -2).filter((g): g is string => typeof g === "string");
      const replacement = rule.replace ? rule.replace(match, ...groups) : "[" + rule.kind + "]";
      counts[rule.kind] = (counts[rule.kind] ?? 0) + 1;
      // The replaced part starts after a kept label (rules with groups keep the label prefix).
      // Numbered per letter ([IBAN_1], [IBAN_2]); the same original value gets the same number.
      const placeholder = numberedPlaceholder(rule.kind, match, replacement, numbering);
      const kept = replacement.length - ("[" + rule.kind + "]").length;
      next.push({
        placeholder,
        original: match.slice(kept),
        maskedStart: offset + delta + kept,
        originalStart: 0,
      });
      delta += kept + placeholder.length - match.length;
      return replacement.slice(0, kept) + placeholder;
    });
    spans = remapSpans(previous, next);
  }
  let shift = 0;
  for (const span of spans) {
    span.originalStart = span.maskedStart - shift;
    shift += span.placeholder.length - span.original.length;
  }
  return { text, counts, spans };
}

/**
 * Spans are recorded per pass against that pass's input. Placeholders inserted by earlier passes are
 * shifted by the length changes that later replacements before them introduced.
 */
function remapSpans(previous: MaskSpan[], current: MaskSpan[]): MaskSpan[] {
  const shifted = previous.map((p) => {
    let shift = 0;
    for (const c of current) {
      if (c.maskedStart < p.maskedStart + shift) shift += c.placeholder.length - c.original.length;
    }
    return { ...p, maskedStart: p.maskedStart + shift };
  });
  return [...shifted, ...current].sort((a, b) => a.maskedStart - b.maskedStart);
}

interface Numbering {
  byValue: Map<string, string>;
  next: Partial<Record<PiiKind, number>>;
}

/** [KIND_n], numbered per kind in order of first appearance; identical values share a number. */
function numberedPlaceholder(
  kind: PiiKind,
  match: string,
  replacement: string,
  n: Numbering,
): string {
  const kept = replacement.length - (kind.length + 2);
  const value = match.slice(kept).replace(/\s+/g, "").toUpperCase();
  const key = kind + ":" + value;
  const existing = n.byValue.get(key);
  if (existing) return existing;
  const num = (n.next[kind] ?? 0) + 1;
  n.next[kind] = num;
  const placeholder = "[" + kind + "_" + num + "]";
  n.byValue.set(key, placeholder);
  return placeholder;
}
