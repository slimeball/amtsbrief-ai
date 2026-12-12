import type { LetterAnalysis } from "@amtsbrief/shared";
import { describe, expect, it } from "vitest";
import { maskPii } from "./pii-masker.js";
import { restoreQuote, restoreSourceQuotes } from "./quote-restore.js";

const OCR = [
  "Finanzamt Musterstadt",
  "Steuer-ID: 12 345 678 901",
  "Bitte überweisen Sie den Betrag von 1.234,56 EUR bis zum 18.12.2026",
  "auf das Konto IBAN DE89 3704 0044 0532 0130 00 oder IBAN DE02 1203 0000 0000 2020 51.",
  "Bitte nutzen Sie IBAN DE89 3704 0044 0532 0130 00 für Rückzahlungen.",
  "Fragen: 030 1234567 oder max@example.com",
].join("\n");

describe("numbered placeholders", () => {
  it("numbers per letter; the same value gets the same placeholder", () => {
    const m = maskPii(OCR);
    expect(m.text).toContain("IBAN [IBAN_1] oder IBAN [IBAN_2]");
    expect(m.text).toContain("nutzen Sie IBAN [IBAN_1] für");
    expect(m.text).toContain("Steuer-ID: [TAX_ID_1]");
  });
});

describe("restoreQuote (numbered placeholders, deterministic map)", () => {
  const masked = maskPii(OCR);

  it("restores two different IBANs to their own values", () => {
    expect(restoreQuote("auf das Konto IBAN [IBAN_1] oder", OCR, masked)).toBe(
      "auf das Konto IBAN DE89 3704 0044 0532 0130 00 oder",
    );
    expect(restoreQuote("oder IBAN [IBAN_2].", OCR, masked)).toBe(
      "oder IBAN DE02 1203 0000 0000 2020 51.",
    );
  });

  it("restores a repeated IBAN (same placeholder) in both places", () => {
    expect(restoreQuote("nutzen Sie IBAN [IBAN_1] für", OCR, masked)).toBe(
      "nutzen Sie IBAN DE89 3704 0044 0532 0130 00 für",
    );
    expect(restoreQuote("IBAN [IBAN_1]", OCR, masked)).toBe("IBAN DE89 3704 0044 0532 0130 00");
  });

  it("strips a truncated trailing placeholder, then restores", () => {
    expect(restoreQuote("auf das Konto IBAN [IBA", OCR, masked)).toBe("auf das Konto IBAN");
    expect(restoreQuote("oder IBAN [IBAN_2", OCR, masked)).toBe("oder IBAN");
    expect(restoreQuote("Steuer-ID: [TAX_ID_1", OCR, masked)).toBe("Steuer-ID:");
  });

  it("keeps the masked quote when the restored text is not in the original", () => {
    expect(restoreQuote("zahlen Sie IBAN [IBAN_1] sofort", OCR, masked)).toBe(
      "zahlen Sie IBAN [IBAN_1] sofort",
    );
  });

  it("keeps the masked quote for unknown placeholders", () => {
    expect(restoreQuote("oder IBAN [IBAN_9].", OCR, masked)).toBe("oder IBAN [IBAN_9].");
  });

  it("leaves quotes without placeholders unchanged", () => {
    expect(restoreQuote("Betrag von 1.234,56 EUR", OCR, masked)).toBe("Betrag von 1.234,56 EUR");
  });

  it("restoreSourceQuotes never reports failures", () => {
    const an = {
      deadlines: [{ sourceQuote: "bis zum 18.12.2026" }],
      amounts: [{ sourceQuote: "oder IBAN [IBAN_2]." }, { sourceQuote: "oder IBAN [IBAN_9]." }],
    } as unknown as LetterAnalysis;
    expect(restoreSourceQuotes(an, OCR, masked)).toEqual([]);
    expect(an.amounts[0]!.sourceQuote).toBe("oder IBAN DE02 1203 0000 0000 2020 51.");
    expect(an.amounts[1]!.sourceQuote).toBe("oder IBAN [IBAN_9].");
  });
});
