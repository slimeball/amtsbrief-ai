import type { LetterAnalysis } from "@amtsbrief/shared";

/** Collapses whitespace and unifies typographic quotes/dashes, which OCR and LLMs vary freely. */
export function normaliseForQuote(s: string): string {
  return s
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/-\s*\n\s*/g, "") // hyphenated line breaks
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Anti-hallucination check (AC4.3): every deadline/amount must quote the letter verbatim.
 * Quotes are accepted against the original or the PII-masked text (the model only saw the latter).
 * Returns the paths of quotes that could not be found.
 */
export function findUnverifiedQuotes(analysis: LetterAnalysis, sources: string[]): string[] {
  const haystacks = sources.map(normaliseForQuote);
  const missing: string[] = [];
  const check = (path: string, quote: string) => {
    const q = normaliseForQuote(quote);
    if (!q || !haystacks.some((h) => h.includes(q))) missing.push(path);
  };
  analysis.deadlines.forEach((d, i) => check(`deadlines.${i}.sourceQuote`, d.sourceQuote));
  analysis.amounts.forEach((a, i) => check(`amounts.${i}.sourceQuote`, a.sourceQuote));
  return missing;
}
