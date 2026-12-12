import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import {
  type ExplainLang,
  type GeneratingResponse,
  type LetterAnalysis,
  type LetterExplanation,
  LetterExplanationSchema,
  letterExplanationJsonSchema,
} from "@amtsbrief/shared";
import { LlmProvider } from "../ai/llm-provider.js";
import { maskPii } from "../ai/pii-masker.js";
import { explanationSystem, explanationUserPrompt } from "../ai/prompts.js";
import { completeStructured } from "../ai/structured-output.js";
import { AppError } from "../common/app-error.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { type ExplainJob, PipelineQueues } from "../queues/queues.js";
import { jsonSchemaFor } from "./json-schema.js";

export type ExplanationLookup = { status: "READY"; data: LetterExplanation } | GeneratingResponse;

/** F5: one cached explanation per (letter, language); generated lazily from the stored analysis. */
@Injectable()
export class ExplanationService {
  private readonly logger = new Logger(ExplanationService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(LlmProvider) private readonly llm: LlmProvider,
    @Inject(PipelineQueues) private readonly queues: PipelineQueues,
  ) {}

  async getOrRequest(
    userId: string,
    letterId: string,
    language: ExplainLang,
  ): Promise<ExplanationLookup> {
    const letter = await this.prisma.letter.findFirst({
      where: { id: letterId, userId },
      select: { id: true, status: true },
    });
    if (!letter) throw new AppError("LETTER_NOT_FOUND", HttpStatus.NOT_FOUND, "Letter not found.");
    const cached = await this.prisma.explanation.findUnique({
      where: { letterId_language: { letterId, language } },
    });
    if (cached) return { status: "READY", data: cached.data as LetterExplanation };
    // docs/api.md "Explanation status rules": 409 LETTER_NOT_READY only for FAILED (will never succeed);
    // while the letter is still being processed the client gets 202 GENERATING and polls again.
    if (letter.status === "FAILED") {
      throw new AppError(
        "LETTER_NOT_READY",
        HttpStatus.CONFLICT,
        "This letter could not be analysed, so no explanation is available.",
      );
    }
    // Before READY, the analysis job enqueues the default language itself; other languages are requested on the next poll.
    if (letter.status === "READY") await this.queues.enqueueExplain({ letterId, language });
    return { status: "GENERATING" };
  }

  async generate(job: ExplainJob): Promise<void> {
    const letter = await this.prisma.letter.findUnique({
      where: { id: job.letterId },
      include: { analysis: true },
    });
    if (!letter?.analysis || !letter.ocrText) return;
    const existing = await this.prisma.explanation.findUnique({
      where: { letterId_language: { letterId: letter.id, language: job.language } },
    });
    if (existing) return;

    const masked = maskPii(letter.ocrText).text;
    const result = await completeStructured(
      this.llm,
      {
        schemaName: "LetterExplanation",
        jsonSchema: jsonSchemaFor(letterExplanationJsonSchema, "LetterExplanation"),
        system: explanationSystem(job.language),
        user: explanationUserPrompt(letter.analysis.data as LetterAnalysis, masked),
        letterText: masked,
        language: job.language,
      },
      LetterExplanationSchema,
      (d) => (d.language === job.language ? [] : [`language: expected "${job.language}"`]),
    );
    if (!(await this.prisma.letter.count({ where: { id: letter.id } }))) return;
    try {
      await this.prisma.explanation.upsert({
        where: { letterId_language: { letterId: letter.id, language: job.language } },
        create: { letterId: letter.id, language: job.language, data: result.data },
        update: { data: result.data },
      });
    } catch (err) {
      // Deleted between the check and the write (cascade removes explanations): nothing to do.
      if (!(await this.prisma.letter.count({ where: { id: letter.id } }))) return;
      throw err;
    }
    this.logger.log(`letter ${letter.id} explanation ${job.language} cached`);
  }
}
