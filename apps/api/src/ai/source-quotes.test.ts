import type { LetterAnalysis } from "@amtsbrief/shared";
import { describe, expect, it } from "vitest";
import { findUnverifiedQuotes, normaliseForQuote } from "./source-quotes.js";

const base = {
  deadlines: [
    {
      date: "2026-12-31",
      description: "x",
      isLegalDeadline: true,
      sourceQuote: "bis spätestens 31.12.2026",
    },
  ],
  amounts: [
    {
      amountCents: 12345,
      currency: "EUR",
      description: "x",
      direction: "TO_PAY",
      sourceQuote: "Betrag von 123,45 €",
    },
  ],
} as unknown as LetterAnalysis;

describe("findUnverifiedQuotes", () => {
  it("accepts quotes that differ only in whitespace, line breaks and quote style", () => {
    const ocr =
      "Die Erklärung ist bis\n  spätestens 31.12.2026 abzugeben. Ein Betrag von 123,45 € ist fällig.";
    expect(findUnverifiedQuotes(base, [ocr])).toEqual([]);
    expect(normaliseForQuote("„Frist“ – Ende")).toBe('"Frist" - Ende');
  });

  it("reports invented quotes by path", () => {
    expect(findUnverifiedQuotes(base, ["bis spätestens 31.12.2026"])).toEqual([
      "amounts.0.sourceQuote",
    ]);
  });

  it("accepts a quote found only in the masked text", () => {
    const masked = "bis spätestens 31.12.2026 auf [IBAN]. Betrag von 123,45 €";
    expect(findUnverifiedQuotes(base, ["unrelated", masked])).toEqual([]);
  });
});
