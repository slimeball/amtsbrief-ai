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

describe("restoreQuote (review S3)", () => {
  const masked = maskPii(OCR);

  it("masks the fixture as expected", () => {
    expect(masked.text).toContain("[IBAN] oder IBAN [IBAN]");
  });

  it("restores a quote that only matches the masked text", () => {
    expect(restoreQuote("auf das Konto IBAN [IBAN] oder", OCR, masked)).toBe(
      "auf das Konto IBAN DE89 3704 0044 0532 0130 00 oder",
    );
  });

  it("maps repeated placeholders to the right occurrence", () => {
    expect(restoreQuote("oder IBAN [IBAN].", OCR, masked)).toBe(
      "oder IBAN DE02 1203 0000 0000 2020 51.",
    );
  });

  it("restores quotes with a kept label and tolerates whitespace differences", () => {
    expect(restoreQuote("Steuer-ID:  [TAX_ID]", OCR, masked)).toBe("Steuer-ID: 12 345 678 901");
    expect(restoreQuote("Fragen: [PHONE] oder [EMAIL]", OCR, masked)).toBe(
      "Fragen: 030 1234567 oder max@example.com",
    );
  });

  it("leaves quotes that already occur in the original unchanged", () => {
    expect(restoreQuote("Betrag von 1.234,56 EUR", OCR, masked)).toBe("Betrag von 1.234,56 EUR");
  });

  it("returns null for invented quotes", () => {
    expect(restoreQuote("pay 9.999,00 EUR to [IBAN]", OCR, masked)).toBeNull();
  });

  it("restores every quote in an analysis and reports failures by path", () => {
    const a = {
      deadlines: [{ sourceQuote: "bis zum 18.12.2026" }],
      amounts: [{ sourceQuote: "IBAN [IBAN] oder" }, { sourceQuote: "invented [IBAN]" }],
    } as unknown as LetterAnalysis;
    expect(restoreSourceQuotes(a, OCR, masked)).toEqual(["amounts.1.sourceQuote"]);
    expect(a.amounts[0]!.sourceQuote).toBe("IBAN DE89 3704 0044 0532 0130 00 oder");
    expect(JSON.stringify(a)).not.toContain("[IBAN] oder");
  });
});
