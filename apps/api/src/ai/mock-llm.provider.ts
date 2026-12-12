import type { ExplainLang, LetterAnalysis, LetterExplanation } from "@amtsbrief/shared";
import { normaliseForQuote } from "./source-quotes.js";
import { type FixtureStore } from "./fixtures.js";
import { LlmProvider, type LlmRequest, type LlmResponse } from "./llm-provider.js";
import { maskPii } from "./pii-masker.js";

/**
 * Deterministic LLM stand-in. For analysis it returns the fixture whose (masked) text equals the
 * prompt's letter text; for unknown text it extracts dates/amounts heuristically, always quoting
 * the text verbatim, so the output passes the same validation as a real model's.
 */
export class MockLlmProvider extends LlmProvider {
  readonly name = "mock";
  constructor(private readonly fixtures: FixtureStore) {
    super();
  }

  complete(req: LlmRequest): Promise<LlmResponse> {
    const analysis = this.findAnalysis(req.letterText) ?? heuristicAnalysis(req.letterText);
    const content =
      req.schemaName === "LetterAnalysis" ? analysis : explanation(req.language ?? "en", analysis);
    return Promise.resolve({ content: JSON.stringify(content), model: "mock-llm-1" });
  }

  private findAnalysis(letterText: string): LetterAnalysis | null {
    const target = normaliseForQuote(letterText);
    for (const f of this.fixtures.all()) {
      if (
        f.analysis &&
        (normaliseForQuote(maskPii(f.text).text) === target || normaliseForQuote(f.text) === target)
      ) {
        return f.analysis;
      }
    }
    return null;
  }
}

const DATE_RE = /(\d{1,2})\.(\d{1,2})\.(\d{4})/g;
const AMOUNT_RE = /(\d{1,3}(?:\.\d{3})*,\d{2})\s?(?:€|EUR|Euro)/g;

function lineAround(text: string, index: number): string {
  const start = text.lastIndexOf("\n", index) + 1;
  const end = text.indexOf("\n", index);
  return text
    .slice(start, end === -1 ? undefined : end)
    .trim()
    .slice(0, 300);
}

export function heuristicAnalysis(text: string): LetterAnalysis {
  const dates = [...text.matchAll(DATE_RE)].map((m) => ({
    iso: `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`,
    quote: lineAround(text, m.index),
  }));
  const [letterDate, ...rest] = dates;
  const amounts = [...text.matchAll(AMOUNT_RE)].slice(0, 10).map((m) => ({
    amountCents: Math.round(Number(m[1]!.replace(/\./g, "").replace(",", ".")) * 100),
    currency: "EUR" as const,
    description: "Amount mentioned in the letter",
    direction: "INFORMATIONAL" as const,
    sourceQuote: lineAround(text, m.index),
  }));
  const firstLine =
    text
      .split("\n")
      .find((l) => l.trim())
      ?.trim()
      .slice(0, 200) || "Unknown sender";
  return {
    schemaVersion: "1.0",
    sender: { name: firstLine, category: "OTHER" },
    letterDate: letterDate?.iso ?? null,
    referenceNumbers: [],
    subjectDe: (/Betreff:?\s*(.+)/.exec(text)?.[1] ?? "").slice(0, 300),
    deadlines: rest.slice(0, 10).map((d) => ({
      date: d.iso,
      description: "Date mentioned in the letter",
      isLegalDeadline: false,
      sourceQuote: d.quote,
    })),
    amounts,
    urgency: "MEDIUM",
    urgencyReason: "Mock analysis.",
    actionItems: [
      {
        title: "Read the letter and check the dates",
        dueDate: rest[0]?.iso ?? null,
        required: true,
      },
    ],
    warnings: [],
  };
}

function explanation(language: ExplainLang, a: LetterAnalysis): LetterExplanation {
  const due = a.deadlines[0]?.date;
  const texts: Record<ExplainLang, { summary: string; todo: string; consequence: string }> = {
    en: {
      summary: `This letter is from ${a.sender.name}. It is about: ${a.subjectDe || "an official matter"}.`,
      todo: due ? `Act before ${due}.` : "Read the letter and keep it for your records.",
      consequence: "Missing the deadline can lead to fees or other consequences.",
    },
    zh: {
      summary: `这封信来自 ${a.sender.name}，内容涉及：${a.subjectDe || "一项官方事务"}。`,
      todo: due ? `请在 ${due} 之前处理。` : "请阅读信件并妥善保存。",
      consequence: "错过截止日期可能会产生费用或其他后果。",
    },
    de_simple: {
      summary: `Dieser Brief ist von ${a.sender.name}. Es geht um: ${a.subjectDe || "eine Sache vom Amt"}.`,
      todo: due
        ? `Bitte handeln Sie vor dem ${due}.`
        : "Bitte lesen Sie den Brief und heben Sie ihn auf.",
      consequence: "Wenn Sie die Frist verpassen, kann es Kosten geben.",
    },
  };
  const t = texts[language];
  return {
    schemaVersion: "1.0",
    language,
    summary: t.summary.slice(0, 800),
    whatYouNeedToDo: [t.todo, ...a.actionItems.map((i) => i.title)].slice(0, 10),
    consequencesIfIgnored: a.deadlines.length ? t.consequence : null,
    glossary: [
      {
        termDe: "Frist",
        explanation:
          language === "zh"
            ? "期限"
            : language === "de_simple"
              ? "Bis zu diesem Tag müssen Sie etwas tun."
              : "Deadline",
      },
    ],
  };
}
