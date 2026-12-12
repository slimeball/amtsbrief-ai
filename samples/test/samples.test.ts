import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LetterAnalysisSchema, LetterCategory, Urgency } from "@amtsbrief/shared";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..");
const FOOTER = "FICTIONAL SAMPLE – NOT A REAL DOCUMENT";
const ids = readdirSync(dir)
  .filter((f) => f.endsWith(".expected.json"))
  .map((f) => f.replace(/\.expected\.json$/, ""))
  .sort();

const read = (id: string, ext: string) => readFileSync(join(dir, id + ext), "utf8");

describe("fabricated sample letters", () => {
  it("ships the three required letters, including the e2e default finanzamt-fabricated-01", () => {
    expect(ids).toEqual(
      expect.arrayContaining([
        "finanzamt-fabricated-01",
        "auslaenderbehoerde-fabricated-01",
        "krankenkasse-fabricated-01",
      ]),
    );
  });

  describe.each(ids)("%s", (id) => {
    const text = read(id, ".txt");
    const raw = JSON.parse(read(id, ".expected.json"));

    it("has a PDF, a photo variant and ground-truth text", () => {
      const files = readdirSync(dir);
      expect(files).toContain(`${id}.pdf`);
      expect(files.some((f) => f === `${id}.png` || f === `${id}.jpg`)).toBe(true);
      expect(text.trim().length).toBeGreaterThan(100);
    });

    it("expected analysis validates against LetterAnalysisSchema from @amtsbrief/shared", () => {
      const parsed = LetterAnalysisSchema.safeParse(raw);
      expect(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues)).toBe(
        true,
      );
      expect(LetterCategory.options).toContain(raw.sender.category);
      expect(Urgency.options).toContain(raw.urgency);
    });

    it("every sourceQuote is a verbatim substring of the .txt (AC4.3)", () => {
      const analysis = LetterAnalysisSchema.parse(raw);
      const quotes = [...analysis.deadlines, ...analysis.amounts].map((x) => x.sourceQuote);
      expect(quotes.length).toBeGreaterThan(0);
      for (const q of quotes) expect(text, `quote not found verbatim: ${q}`).toContain(q);
    });

    it("is marked as fictional and uses only obviously fake identifiers", () => {
      expect(text).toContain(FOOTER);
      for (const iban of text.match(/\bDE\d{2}(?: ?\d{4}){4} ?\d{2}\b/g) ?? []) {
        expect(iban.replace(/\s/g, ""), "IBANs must come from the fake DE00 range").toMatch(
          /^DE00/,
        );
      }
      expect(text).toMatch(/Muster(mann|frau|stadt|straße)/);
    });
  });
});
