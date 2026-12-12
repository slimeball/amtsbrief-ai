import type { LetterAnalysis } from "@amtsbrief/shared";
import type { MaskResult } from "./pii-masker.js";
import { normaliseForQuote } from "./source-quotes.js";

const KINDS = "IBAN|TAX_ID|SV_NUMBER|BIRTH_DATE|EMAIL|PHONE";
const PLACEHOLDER = new RegExp(`\\[(?:${KINDS})_\\d+\\]`, "g");
const COMPLETE_AT_END = new RegExp(`\\[(?:${KINDS})_\\d+\\]$`);
/** A placeholder cut off at the very end of a quote, e.g. "IBAN: [IBA", "[IBAN_1" or "[IBAN_". */
const TRAILING_PARTIAL = /\s*\[[A-Z_0-9]*\]?$/;

const occursIn = (haystack: string, needle: string) =>
  normaliseForQuote(haystack).includes(normaliseForQuote(needle));

/**
 * Restores numbered mask placeholders ([IBAN_1], ...) inside a sourceQuote to the original letter
 * text via the in-memory placeholder -> value map (review S3). A truncated partial placeholder at
 * the END of the quote is stripped first. The restored quote must occur in the original OCR text;
 * otherwise (unknown placeholder, or not found) the masked quote is kept unchanged. Never fails.
 */
export function restoreQuote(quote: string, original: string, masked: MaskResult): string {
  let q = quote;
  if (!COMPLETE_AT_END.test(q)) {
    const partial = TRAILING_PARTIAL.exec(q);
    // Only treat it as a cut-off placeholder if it starts like one of ours ("[I", "[IBAN", "[TAX"...).
    if (
      partial &&
      /^\s*\[(?:I|IB|IBA|T|TA|TX|S|SV|B|BI|E|EM|P|PH|[A-Z]+_?\d*)/.test(partial[0]) &&
      partial[0].includes("[")
    ) {
      const frag = partial[0].replace(/^\s*\[/, "").replace(/\]$/, "");
      const looksLikeOurs = ["IBAN", "TAX_ID", "SV_NUMBER", "BIRTH_DATE", "EMAIL", "PHONE"].some(
        (k) => k.startsWith(frag.split("_")[0] ?? "") || (frag.split("_")[0] ?? "").startsWith(k),
      );
      if (frag.length > 0 && looksLikeOurs) q = q.slice(0, partial.index);
    }
  }
  PLACEHOLDER.lastIndex = 0;
  if (!PLACEHOLDER.test(q))
    return q === quote ? quote : occursIn(original, q) && q.trim() ? q.trim() : quote;

  const values = new Map<string, string>();
  for (const span of masked.spans)
    if (!values.has(span.placeholder)) values.set(span.placeholder, span.original);
  let unknown = false;
  const restored = q.replace(PLACEHOLDER, (ph) => {
    const v = values.get(ph);
    if (v === undefined) unknown = true;
    return v ?? ph;
  });
  if (unknown || !occursIn(original, restored)) return quote;
  return restored;
}

/** Applies restoreQuote to every deadline/amount quote. Never fails the letter. */
export function restoreSourceQuotes(
  analysis: LetterAnalysis,
  original: string,
  masked: MaskResult,
): string[] {
  analysis.deadlines.forEach((d) => {
    d.sourceQuote = restoreQuote(d.sourceQuote, original, masked);
  });
  analysis.amounts.forEach((a) => {
    a.sourceQuote = restoreQuote(a.sourceQuote, original, masked);
  });
  return [];
}
