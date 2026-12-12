import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LetterAnalysisSchema, type LetterAnalysis } from "@amtsbrief/shared";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FIXTURES_DIR,
  FixtureStore,
  fixtureNameFor,
  resolveFixturesDir,
} from "../src/ai/fixtures.js";
import { MockLlmProvider } from "../src/ai/mock-llm.provider.js";
import { MockOcrProvider } from "../src/ai/mock-ocr.provider.js";
import { maskPii } from "../src/ai/pii-masker.js";
import { findUnverifiedQuotes } from "../src/ai/source-quotes.js";

const analyse = async (llm: MockLlmProvider, text: string): Promise<LetterAnalysis> => {
  const masked = maskPii(text).text;
  const res = await llm.complete({
    schemaName: "LetterAnalysis",
    jsonSchema: {},
    system: "",
    user: "",
    letterText: masked,
  });
  return LetterAnalysisSchema.parse(JSON.parse(res.content));
};

describe("mock providers", () => {
  it("derive the fixture id from the upload name", () => {
    expect(fixtureNameFor("finanzamt-fabricated-01.pdf")).toBe("finanzamt-fabricated-01");
    expect(fixtureNameFor("finanzamt-fabricated-01.jpg")).toBe("finanzamt-fabricated-01");
    expect(fixtureNameFor("krankenkasse-fabricated-01-photo.heic")).toBe(
      "krankenkasse-fabricated-01",
    );
    expect(resolveFixturesDir("./samples")).toBe(DEFAULT_FIXTURES_DIR);
  });

  it("serve <id>.txt / <id>.expected.json from MOCK_FIXTURES_DIR, with test hooks", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fixtures-"));
    const text = "Amt Musterstadt\nZahlen Sie 10,00 EUR bis 20.12.2026.\n";
    const expected = {
      schemaVersion: "1.0",
      sender: { name: "Amt Musterstadt", category: "OTHER" },
      letterDate: null,
      referenceNumbers: [],
      subjectDe: "",
      deadlines: [
        {
          date: "2026-12-20",
          description: "Pay",
          isLegalDeadline: true,
          sourceQuote: "bis 20.12.2026",
        },
      ],
      amounts: [],
      urgency: "HIGH",
      urgencyReason: "Soon",
      actionItems: [],
      warnings: [],
    };
    writeFileSync(join(dir, "amt-01.txt"), text);
    writeFileSync(join(dir, "amt-01.expected.json"), JSON.stringify(expected));
    const store = new FixtureStore(dir);
    const ocr = new MockOcrProvider(store);
    expect(await ocr.recognize({ pages: [], originalName: "amt-01.jpg" })).toEqual({
      text,
      confidence: 95,
    });
    expect(
      (await ocr.recognize({ pages: [], originalName: "amt-01-lowconf.pdf" })).confidence,
    ).toBe(40);
    await expect(ocr.recognize({ pages: [], originalName: "fail.pdf" })).rejects.toThrow();
    expect(await analyse(new MockLlmProvider(store), text)).toEqual(expected);
  });

  it("falls back to heuristic extraction with verbatim quotes for unknown text", async () => {
    const text =
      "Stadtwerke\nBetrag: 1.234,56 EUR\nBitte zahlen bis 31.01.2027.\nBerlin, 01.12.2026";
    const a = await analyse(new MockLlmProvider(new FixtureStore("/nonexistent")), text);
    expect(a.amounts[0]!.amountCents).toBe(123456);
    expect(findUnverifiedQuotes(a, [text])).toEqual([]);
  });

  // Contract with brief-qa's samples/ (skipped when the folder is not on this branch yet).
  const store = new FixtureStore(resolveFixturesDir(process.env.MOCK_FIXTURES_DIR));
  const samples = store.all().filter((f) => f.analysis && f.name !== "built-in-finanzamt");
  it.skipIf(
    samples.length === 0 || (!existsSync(DEFAULT_FIXTURES_DIR) && !process.env.MOCK_FIXTURES_DIR),
  )(
    "every sample: mock OCR text → mock LLM → expected analysis with verifiable quotes",
    async () => {
      const ocr = new MockOcrProvider(store);
      const llm = new MockLlmProvider(store);
      for (const s of samples) {
        const { text } = await ocr.recognize({ pages: [], originalName: `${s.name}.pdf` });
        const a = await analyse(llm, text);
        expect(a).toEqual(s.analysis);
        expect(findUnverifiedQuotes(a, [text, maskPii(text).text])).toEqual([]);
      }
    },
  );
});
