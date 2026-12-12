import type { LetterAnalysis } from "@amtsbrief/shared";
import { describe, expect, it } from "vitest";
import { maskPii } from "./pii-masker.js";
import { restoreQuote, restoreSourceQuotes } from "./quote-restore.js";

const OCR = [
  "Finanzamt Musterstadt",
  "Steuer-ID: 12 345 678 901",
  "Bitte überweisen Sie den Betrag von 1.234,56 EUR bis zum 18.12.2026",
  "auf das Konto IBAN DE89 3704 0044 0532 0130 00 oder IBAN DE02 1203 0000 0000 2020 51.",
  "Fragen: 030 1234567 oder max@example.com",
].join("\n");

describe("restoreQuote (wildcard matching)", () => {
  const masked = maskPii(OCR);

  it("single match: restores the original value", () => {
    expect(restoreQuote("auf das Konto IBAN [IBAN] oder", OCR, masked)).toBe(
      "auf das Konto IBAN DE89 3704 0044 0532 0130 00 oder",
    );
    expect(restoreQuote("oder IBAN [IBAN].", OCR, masked)).toBe(
      "oder IBAN DE02 1203 0000 0000 2020 51.",
    );
    expect(restoreQuote("Steuer-ID: [TAX_ID]", OCR, masked)).toBe("Steuer-ID: 12 345 678 901");
  });

  it("multiple matches (two IBANs): keeps the masked quote as-is", () => {
    expect(restoreQuote("IBAN [IBAN]", OCR, masked)).toBe("IBAN [IBAN]");
  });

  it("truncated trailing placeholder is stripped, then matched", () => {
    expect(restoreQuote("auf das Konto IBAN [IBA", OCR, masked)).toBe(
      "auf das Konto IBAN DE89 3704 0044 0532 0130 00",
    );
    expect(restoreQuote("auf das Konto IBAN [IBAN", OCR, masked)).toBe(
      "auf das Konto IBAN DE89 3704 0044 0532 0130 00",
    );
  });

  it("no match: keeps the quote as-is and never fails", () => {
    expect(restoreQuote("pay 9.999,00 EUR to [IBAN]", OCR, masked)).toBe(
      "pay 9.999,00 EUR to [IBAN]",
    );
  });

  it("leaves quotes without placeholders unchanged", () => {
    expect(restoreQuote("Betrag von 1.234,56 EUR", OCR, masked)).toBe("Betrag von 1.234,56 EUR");
  });

  it("tolerates whitespace differences", () => {
    expect(restoreQuote("Fragen:  [PHONE] oder [EMAIL]", OCR, masked)).toBe(
      "Fragen: 030 1234567 oder max@example.com",
    );
  });

  it("restoreSourceQuotes updates all quotes and reports nothing as failed", () => {
    const an = {
      deadlines: [{ sourceQuote: "bis zum 18.12.2026" }],
      amounts: [{ sourceQuote: "oder IBAN [IBAN]." }, { sourceQuote: "IBAN [IBAN]" }],
    } as unknown as LetterAnalysis;
    expect(restoreSourceQuotes(an, OCR, masked)).toEqual([]);
    expect(an.amounts[0]!.sourceQuote).toBe("oder IBAN DE02 1203 0000 0000 2020 51.");
    expect(an.amounts[1]!.sourceQuote).toBe("IBAN [IBAN]");
  });
});
