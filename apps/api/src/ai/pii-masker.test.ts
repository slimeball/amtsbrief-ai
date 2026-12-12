import { describe, expect, it } from "vitest";
import { maskPii } from "./pii-masker.js";

describe("maskPii", () => {
  it("masks grouped and ungrouped German IBANs", () => {
    const r = maskPii(
      "Bitte überweisen Sie auf DE89 3704 0044 0532 0130 00 oder DE89370400440532013000.",
    );
    expect(r.text).toBe("Bitte überweisen Sie auf [IBAN_1] oder [IBAN_1].");
    expect(r.counts.IBAN).toBe(2);
  });

  it("masks the Steuer-ID and a labelled Steuernummer but keeps the label", () => {
    const r = maskPii("Steuer-ID: 12 345 678 901\nSteuernummer 21/815/08150");
    expect(r.text).toBe("Steuer-ID: [TAX_ID_1]\nSteuernummer [TAX_ID_2]");
  });

  it("masks labelled birth dates but keeps deadlines and letter dates", () => {
    const r = maskPii(
      "Max Muster, geb. am 01.02.1990. Zahlen Sie bis zum 15.01.2027. Berlin, 20.11.2026",
    );
    expect(r.text).toBe(
      "Max Muster, geb. am [BIRTH_DATE_1]. Zahlen Sie bis zum 15.01.2027. Berlin, 20.11.2026",
    );
    expect(r.counts).toEqual({ BIRTH_DATE: 1 });
  });

  it("masks Sozialversicherungsnummer, email and phone", () => {
    const r = maskPii("SV-Nr. 65 170839 J 003, E-Mail max@example.de, Tel. 030 1234567");
    expect(r.text).toBe("SV-Nr. [SV_NUMBER_1], E-Mail [EMAIL_1], Tel. [PHONE_1]");
  });

  it("does not touch money amounts, dates or Aktenzeichen", () => {
    const text = "Betrag: 1.234,56 EUR fällig am 31.12.2026. Aktenzeichen: ABH-2026-0042";
    expect(maskPii(text)).toEqual({ text, counts: {}, spans: [] });
  });
});
