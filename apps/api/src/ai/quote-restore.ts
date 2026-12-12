import type { LetterAnalysis } from "@amtsbrief/shared";
import type { MaskResult } from "./pii-masker.js";
import { normaliseForQuote } from "./source-quotes.js";

/** Normalises like normaliseForQuote but also returns, per normalised char, its index in the raw string. */
function normaliseWithMap(s: string): { text: string; map: number[] } {
  // Same replacements as normaliseForQuote, tracked char by char.
  const chars: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i]!;
    if (/[\u201C\u201D\u201E\u00AB\u00BB]/.test(c)) c = '"';
    else if (/[\u2018\u2019\u201A]/.test(c)) c = "'";
    else if (/[\u2013\u2014]/.test(c)) c = "-";
    chars.push(c);
    map.push(i);
  }
  // hyphenated line breaks: /-\s*\n\s*/ -> ""
  const out: string[] = [];
  const outMap: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === "-") {
      let j = i + 1;
      let sawNl = false;
      while (j < chars.length && /\s/.test(chars[j]!)) {
        if (chars[j] === "\n") sawNl = true;
        j++;
      }
      if (sawNl) {
        i = j - 1;
        continue;
      }
    }
    out.push(chars[i]!);
    outMap.push(map[i]!);
  }
  // collapse whitespace runs to one space, then trim
  const col: string[] = [];
  const colMap: number[] = [];
  for (let i = 0; i < out.length; i++) {
    if (/\s/.test(out[i]!)) {
      if (col.length && col[col.length - 1] !== " ") {
        col.push(" ");
        colMap.push(outMap[i]!);
      } else if (!col.length) {
        // leading whitespace: skip
      }
      while (i + 1 < out.length && /\s/.test(out[i + 1]!)) i++;
      continue;
    }
    col.push(out[i]!);
    colMap.push(outMap[i]!);
  }
  while (col.length && col[col.length - 1] === " ") {
    col.pop();
    colMap.pop();
  }
  return { text: col.join(""), map: colMap };
}

const containsNormalised = (haystack: string, needle: string) =>
  normaliseForQuote(haystack).includes(normaliseForQuote(needle));

/**
 * Restores mask placeholders inside sourceQuotes to the original letter text (review S3), so the UI
 * never shows "[IBAN]" etc. A quote that already occurs in the original OCR text is left alone.
 * Otherwise the quote is located in the masked text, and every placeholder it covers is replaced by
 * the value it masked. Returns null for a quote that cannot be restored to text that occurs in the
 * original (the caller treats it as unverified).
 */
export function restoreQuote(quote: string, original: string, masked: MaskResult): string | null {
  if (containsNormalised(original, quote)) return quote;
  const q = normaliseForQuote(quote);
  if (!q) return null;
  const m = normaliseWithMap(masked.text);
  const at = m.text.indexOf(q);
  if (at === -1) return null;
  const rawStart = m.map[at]!;
  const rawEnd = m.map[at + q.length - 1]! + 1;
  // Map masked offsets to original offsets using the spans that lie before / inside the range.
  let start = rawStart;
  let end = rawEnd;
  let shiftBefore = 0;
  const pieces: { from: number; to: number; original: string }[] = [];
  for (const span of masked.spans) {
    const spanEnd = span.maskedStart + span.placeholder.length;
    const diff = span.placeholder.length - span.original.length;
    if (spanEnd <= rawStart) {
      shiftBefore += diff;
      continue;
    }
    if (span.maskedStart >= rawEnd) break;
    pieces.push({ from: span.maskedStart, to: spanEnd, original: span.original });
  }
  start = rawStart - shiftBefore;
  let shiftInside = 0;
  for (const p of pieces) shiftInside += p.to - p.from - p.original.length;
  end = rawEnd - shiftBefore - shiftInside;
  // A quote that starts or ends inside a placeholder is expanded to the whole original value.
  const first = pieces[0];
  if (first && first.from < rawStart) start = first.from - shiftBefore;
  const restored = original.slice(start, end);
  return containsNormalised(original, restored) ? restored : null;
}

/** Applies restoreQuote to every deadline/amount quote. Returns paths that could not be restored. */
export function restoreSourceQuotes(
  analysis: LetterAnalysis,
  original: string,
  masked: MaskResult,
): string[] {
  const failed: string[] = [];
  const fix = (path: string, quote: string): string => {
    const r = restoreQuote(quote, original, masked);
    if (r === null) {
      failed.push(path);
      return quote;
    }
    return r;
  };
  analysis.deadlines.forEach((d, i) => {
    d.sourceQuote = fix(`deadlines.${i}.sourceQuote`, d.sourceQuote);
  });
  analysis.amounts.forEach((a, i) => {
    a.sourceQuote = fix(`amounts.${i}.sourceQuote`, a.sourceQuote);
  });
  return failed;
}
