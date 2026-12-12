/**
 * Data minimisation before text leaves our infrastructure (GDPR Art. 5(1)(c), AC4.4).
 * Masks identifiers the LLM does not need to understand a letter. Dates that are not birth dates
 * and money amounts are kept because they are the point of the analysis.
 */
export type PiiKind = "IBAN" | "TAX_ID" | "SV_NUMBER" | "BIRTH_DATE" | "EMAIL" | "PHONE";

export interface MaskResult {
  text: string;
  /** Counts per kind; safe to log (no content). */
  counts: Partial<Record<PiiKind, number>>;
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
  let text = input;
  for (const rule of RULES) {
    text = text.replace(rule.pattern, (match: string, ...rest: unknown[]) => {
      counts[rule.kind] = (counts[rule.kind] ?? 0) + 1;
      const groups = rest.filter((g): g is string => typeof g === "string");
      return rule.replace ? rule.replace(match, ...groups) : `[${rule.kind}]`;
    });
  }
  return { text, counts };
}
