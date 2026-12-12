import { describe, expect, it } from "vitest";
import { LetterAnalysisSchema, letterAnalysisJsonSchema } from "../src/index.js";

const valid = {
  schemaVersion: "1.0",
  sender: { name: "Finanzamt Berlin-Mitte", category: "TAX" },
  letterDate: "2026-11-20",
  referenceNumbers: [{ label: "Steuernummer", value: "[TAX_ID]" }],
  subjectDe: "Aufforderung zur Abgabe der Einkommensteuererklärung 2025",
  deadlines: [
    {
      date: "2026-12-31",
      description: "Submit 2025 income tax return",
      isLegalDeadline: true,
      sourceQuote: "bis spätestens 31.12.2026 abzugeben",
    },
  ],
  amounts: [],
  urgency: "HIGH",
  urgencyReason: "Legal deadline within 3 weeks; late filing surcharge possible.",
  actionItems: [{ title: "File tax return via ELSTER", dueDate: "2026-12-31", required: true }],
  warnings: [],
};

describe("LetterAnalysisSchema", () => {
  it("accepts a well-formed analysis", () => {
    expect(LetterAnalysisSchema.parse(valid)).toEqual(valid);
  });

  it("rejects non-ISO dates", () => {
    const bad = { ...valid, letterDate: "20.11.2026" };
    expect(LetterAnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects fractional cents", () => {
    const bad = {
      ...valid,
      amounts: [
        {
          amountCents: 12.5,
          currency: "EUR",
          description: "x",
          direction: "TO_PAY",
          sourceQuote: "x",
        },
      ],
    };
    expect(LetterAnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it("requires a sourceQuote on deadlines (anti-hallucination)", () => {
    const { sourceQuote: _omit, ...noQuote } = valid.deadlines[0]!;
    expect(LetterAnalysisSchema.safeParse({ ...valid, deadlines: [noQuote] }).success).toBe(false);
  });

  it("exports a JSON Schema usable as an LLM response format", () => {
    const schema = letterAnalysisJsonSchema as { definitions?: Record<string, { type?: string }> };
    expect(schema.definitions?.LetterAnalysis?.type).toBe("object");
  });
});
