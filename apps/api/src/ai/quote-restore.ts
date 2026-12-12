import type { LetterAnalysis } from "@amtsbrief/shared";
import type { MaskResult } from "./pii-masker.js";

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

const KINDS = "IBAN|TAX_ID|SV_NUMBER|BIRTH_DATE|EMAIL|PHONE";
const PLACEHOLDER = new RegExp(`\\[(?:${KINDS})(?:_\\d+)?\\]`, "g");
const COMPLETE_AT_END = new RegExp(`\\[(?:${KINDS})(?:_\\d+)?\\]$`);
/** A placeholder cut off at the very end of a quote, e.g. "IBAN: [IBA" or "IBAN: [IBAN". */
const TRAILING_PARTIAL = /\s*\[[A-Z_0-9]*\]?$/;
const WILDCARD = "\u0000";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Literal -> regex source on normalised text; whitespace runs (and edges) match any whitespace. */
function literalPattern(lit: string): string {
  const n = lit
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ");
  return escapeRe(n).replace(/ /g, "\\s+");
}

/**
 * Restores mask placeholders inside a sourceQuote to the original letter text (review S3), so the UI
 * does not show "[IBAN]" etc. Each placeholder is treated as a wildcard and the quote is matched
 * against the original OCR text; a truncated partial placeholder at the END of the quote is stripped
 * first and treated as a wildcard too. Exactly one match -> the original substring. Zero or several
 * matches -> the quote is kept as it is (never guessed). Quotes without placeholders are unchanged.
 */
export function restoreQuote(quote: string, original: string, _masked?: MaskResult): string {
  let q = quote;
  let strippedPartial = false;
  if (!COMPLETE_AT_END.test(q)) {
    const partial = TRAILING_PARTIAL.exec(q);
    if (partial && partial.index > 0) {
      q = q.slice(0, partial.index);
      strippedPartial = true;
    }
  }
  const hadPlaceholder = PLACEHOLDER.test(q);
  PLACEHOLDER.lastIndex = 0;
  if (!hadPlaceholder && !strippedPartial) return quote;

  const parts = q.split(PLACEHOLDER);
  if (strippedPartial) parts.push("");
  // Nothing but placeholders: no anchor to match on.
  if (!parts.some((p) => p.trim().length > 0)) return quote;
  const source = parts
    .map(literalPattern)
    .join("(.+?)")
    .replace(/^(\s\+)+/, "")
    .replace(/(\s\+)+$/, "");
  const o = normaliseWithMap(original);
  const re = new RegExp(source, "g");
  const matches: { start: number; end: number }[] = [];
  for (let m = re.exec(o.text); m; m = re.exec(o.text)) {
    matches.push({ start: m.index, end: m.index + m[0].length });
    if (matches.length > 1) break;
    if (m[0].length === 0) re.lastIndex++;
  }
  if (matches.length !== 1) return quote;
  const { start, end } = matches[0]!;
  let rawEnd = o.map[end - 1]! + 1;
  // A wildcard at the end of the quote stops at the first character; extend it to the end of the
  // original value only when the value's extent is known from the mask spans.
  void WILDCARD;
  if (parts[parts.length - 1] === "" && _masked) {
    const span = _masked.spans.find(
      (sp) => sp.originalStart <= rawEnd && rawEnd <= sp.originalStart + sp.original.length,
    );
    if (span) rawEnd = span.originalStart + span.original.length;
    else return quote;
  }
  return original.slice(o.map[start]!, rawEnd).trim();
}

/** Applies restoreQuote to every deadline/amount quote. Never fails the letter. */
export function restoreSourceQuotes(
  analysis: LetterAnalysis,
  original: string,
  masked?: MaskResult,
): string[] {
  analysis.deadlines.forEach((d) => {
    d.sourceQuote = restoreQuote(d.sourceQuote, original, masked);
  });
  analysis.amounts.forEach((a) => {
    a.sourceQuote = restoreQuote(a.sourceQuote, original, masked);
  });
  return [];
}
