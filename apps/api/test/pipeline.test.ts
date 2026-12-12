import {
  LetterAnalysisSchema,
  LetterExplanationSchema,
  type LetterAnalysis,
} from "@amtsbrief/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BUILT_IN_FIXTURE, FixtureStore } from "../src/ai/fixtures.js";
import { LlmProvider, type LlmRequest, type LlmResponse } from "../src/ai/llm-provider.js";
import { MockLlmProvider } from "../src/ai/mock-llm.provider.js";
import { MockOcrProvider } from "../src/ai/mock-ocr.provider.js";
import { FixedClock } from "../src/common/clock.js";
import { LettersService } from "../src/letters/letters.service.js";
import type { PrismaService } from "../src/prisma/prisma.service.js";
import { AnalysisService } from "../src/processing/analysis.service.js";
import { ExplanationService } from "../src/processing/explanation.service.js";
import { OcrPipelineService } from "../src/processing/ocr-pipeline.service.js";
import type { Rasterizer } from "../src/processing/rasterizer.js";
import { RetentionService } from "../src/processing/retention.service.js";
import { FakePrisma } from "./fake-prisma.js";
import { FakeQueues } from "./fake-queues.js";
import { InMemoryStorage } from "./in-memory-storage.js";
import { REFERENCE_DATE } from "./test-app.js";

/** Scripted LLM: returns the queued outputs in order and records every request. */
class ScriptedLlm extends LlmProvider {
  readonly name = "scripted";
  requests: LlmRequest[] = [];
  constructor(private readonly outputs: string[]) {
    super();
  }
  complete(req: LlmRequest): Promise<LlmResponse> {
    this.requests.push(req);
    return Promise.resolve({ content: this.outputs.shift() ?? "{}", model: "scripted-1" });
  }
}

const emptyFixtures = new FixtureStore("/nonexistent");

function setup(llm: LlmProvider = new MockLlmProvider(emptyFixtures)) {
  const prisma = new FakePrisma();
  const db = prisma as unknown as PrismaService;
  const storage = new InMemoryStorage();
  const queues = new FakeQueues();
  const clock = new FixedClock(REFERENCE_DATE);
  const letters = new LettersService(db, storage, queues);
  const rasterizer = { toPages: vi.fn() } as unknown as Rasterizer;
  return {
    prisma,
    storage,
    queues,
    llm,
    letters,
    ocr: new OcrPipelineService(
      db,
      storage,
      new MockOcrProvider(emptyFixtures),
      rasterizer,
      letters,
      queues,
    ),
    analysis: new AnalysisService(db, llm, letters, queues, clock),
    explanations: new ExplanationService(db, llm, queues),
    retention: new RetentionService(db, letters, clock),
    rasterizer,
  };
}

async function seedLetter(s: ReturnType<typeof setup>, over: Record<string, unknown> = {}) {
  const user = await s.prisma.user.create({ data: { email: "a@b.de", passwordHash: "x" } });
  const letter = await s.prisma.letter.create({
    data: {
      userId: user.id,
      storageKey: "",
      mimeType: "application/pdf",
      sizeBytes: 3,
      originalName: "brief.pdf",
      ...over,
    },
  });
  const key = `users/${user.id}/letters/${letter.id}/original.pdf`;
  letter.storageKey = key;
  await s.storage.put(key, Buffer.from("pdf"), "application/pdf");
  return letter;
}

describe("processing pipeline (mock providers, frozen clock 2026-12-13)", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it("runs UPLOADED → OCR → ANALYZING → READY with validated, quote-verified analysis", async () => {
    const letter = await seedLetter(s);
    await s.ocr.run({ letterId: letter.id, explainLang: "en" });
    expect(letter).toMatchObject({
      status: "ANALYZING",
      ocrText: BUILT_IN_FIXTURE.text,
      ocrConfidence: 95,
    });
    expect(s.rasterizer.toPages).not.toHaveBeenCalled(); // mock OCR needs no images
    expect(s.queues.analyze).toEqual([{ letterId: letter.id, explainLang: "en" }]);

    await s.analysis.run(s.queues.analyze[0]!);
    expect(letter).toMatchObject({
      status: "READY",
      senderName: "Finanzamt Musterstadt",
      category: "TAX",
      urgency: "MEDIUM",
    });
    expect((letter.nextDeadline as Date).toISOString().slice(0, 10)).toBe("2027-01-31");
    const data = s.prisma.analyses[0]!.data as LetterAnalysis;
    expect(LetterAnalysisSchema.parse(data)).toEqual(data);
    expect(s.prisma.analyses[0]).toMatchObject({
      model: "mock-llm-1",
      promptVersion: "analysis-v1",
      schemaVersion: "1.0",
    });
    expect(s.queues.explain).toEqual([{ letterId: letter.id, language: "en" }]);

    await s.explanations.generate({ letterId: letter.id, language: "zh" });
    const exp = LetterExplanationSchema.parse(s.prisma.explanations[0]!.data);
    expect(exp.language).toBe("zh");
  });

  it("sends only PII-masked text to the LLM (AC4.4)", async () => {
    const llm = new ScriptedLlm([JSON.stringify(BUILT_IN_FIXTURE.analysis)]);
    s = setup(llm);
    const letter = await seedLetter(s, {
      ocrText: `${BUILT_IN_FIXTURE.text}\nIBAN DE89 3704 0044 0532 0130 00`,
      ocrConfidence: 90,
    });
    await s.analysis.run({ letterId: letter.id });
    expect(llm.requests[0]!.user).toContain("[IBAN_1]");
    expect(llm.requests[0]!.user).not.toContain("DE89 3704");
    expect(llm.requests[0]!.user).toContain("Steuernummer [TAX_ID_1]");
    expect(letter.status).toBe("READY");
  });

  it("adds LOW_OCR_CONFIDENCE below 60 (AC3.2)", async () => {
    const letter = await seedLetter(s, { ocrText: BUILT_IN_FIXTURE.text, ocrConfidence: 42 });
    await s.analysis.run({ letterId: letter.id });
    expect((s.prisma.analyses[0]!.data as LetterAnalysis).warnings).toContain("LOW_OCR_CONFIDENCE");
  });

  it("repairs once: invalid JSON, then a valid answer → READY (AC4.1)", async () => {
    const llm = new ScriptedLlm(["not json", JSON.stringify(BUILT_IN_FIXTURE.analysis)]);
    s = setup(llm);
    const letter = await seedLetter(s, { ocrText: BUILT_IN_FIXTURE.text, ocrConfidence: 90 });
    await s.analysis.run({ letterId: letter.id });
    expect(llm.requests).toHaveLength(2);
    expect(llm.requests[1]!.repair).toEqual({
      previousOutput: "not json",
      errors: ["Output is not valid JSON"],
    });
    expect(letter.status).toBe("READY");
  });

  it("fails after the repair when a sourceQuote is invented (AC4.3)", async () => {
    const invented = structuredClone(BUILT_IN_FIXTURE.analysis!);
    invented.deadlines[0]!.sourceQuote = "Zahlen Sie sofort 9.999,00 Euro";
    const llm = new ScriptedLlm([JSON.stringify(invented), JSON.stringify(invented)]);
    s = setup(llm);
    const letter = await seedLetter(s, { ocrText: BUILT_IN_FIXTURE.text, ocrConfidence: 90 });
    await s.analysis.run({ letterId: letter.id });
    expect(llm.requests[1]!.repair!.errors).toEqual([
      "deadlines.0.sourceQuote: not found verbatim in the letter text",
    ]);
    expect(letter).toMatchObject({ status: "FAILED", failureReason: "ANALYSIS_INVALID_OUTPUT" });
    expect(s.prisma.analyses).toHaveLength(0);
  });

  it("applies urgency rules on top of the model (AC4.5)", async () => {
    const overdue = { ...structuredClone(BUILT_IN_FIXTURE.analysis!), urgency: "LOW" as const };
    overdue.deadlines[0]!.date = "2026-12-01";
    s = setup(new ScriptedLlm([JSON.stringify(overdue)]));
    const letter = await seedLetter(s, { ocrText: BUILT_IN_FIXTURE.text, ocrConfidence: 90 });
    await s.analysis.run({ letterId: letter.id });
    expect(letter.urgency).toBe("CRITICAL");
  });

  it("stops quietly when the letter was deleted mid-pipeline", async () => {
    const letter = await seedLetter(s);
    await s.letters.hardDelete({ id: letter.id, userId: letter.userId as string });
    await expect(s.ocr.run({ letterId: letter.id, explainLang: "en" })).resolves.toBeUndefined();
    await expect(s.analysis.run({ letterId: letter.id })).resolves.toBeUndefined();
    expect(s.queues.analyze).toHaveLength(0);
  });

  it("purges FAILED letters older than 30 days, including storage (spec §7)", async () => {
    const old = await seedLetter(s, { status: "FAILED" });
    old.updatedAt = new Date("2026-11-01T00:00:00Z");
    const recent = await s.prisma.letter.create({
      data: {
        userId: old.userId,
        storageKey: "k2",
        mimeType: "image/png",
        sizeBytes: 1,
        originalName: "b.png",
        status: "FAILED",
      },
    });
    recent.updatedAt = new Date("2026-12-01T00:00:00Z");
    await expect(s.retention.purgeFailed()).resolves.toBe(1);
    expect(s.prisma.letters.map((l) => l.id)).toEqual([recent.id]);
    expect(s.storage.objects.size).toBe(0);
  });
});
