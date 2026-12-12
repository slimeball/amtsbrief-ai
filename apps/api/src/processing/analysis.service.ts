import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  type LetterAnalysis,
  LetterAnalysisSchema,
  SCHEMA_VERSION,
  letterAnalysisJsonSchema,
} from "@amtsbrief/shared";
import { LlmProvider } from "../ai/llm-provider.js";
import { maskPii } from "../ai/pii-masker.js";
import { ANALYSIS_SYSTEM, PROMPT_VERSION, analysisUserPrompt } from "../ai/prompts.js";
import { findUnverifiedQuotes } from "../ai/source-quotes.js";
import { completeStructured, InvalidLlmOutputError } from "../ai/structured-output.js";
import { applyUrgencyRules, todayInGermany } from "../ai/urgency.js";
import { Clock } from "../common/clock.js";
import { LettersService } from "../letters/letters.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { type AnalyzeJob, PipelineQueues } from "../queues/queues.js";
import { jsonSchemaFor } from "./json-schema.js";

export const LOW_OCR_CONFIDENCE_THRESHOLD = 60;

/** F4: mask PII → LLM (structured output) → validate + verify quotes (1 repair) → urgency rules → persist. */
@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(LlmProvider) private readonly llm: LlmProvider,
    @Inject(LettersService) private readonly letters: LettersService,
    @Inject(PipelineQueues) private readonly queues: PipelineQueues,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async run(job: AnalyzeJob): Promise<void> {
    const letter = await this.prisma.letter.findUnique({ where: { id: job.letterId } });
    if (!letter?.ocrText) return;
    const ocrText = letter.ocrText;

    const masked = maskPii(ocrText);
    this.logger.log(`letter ${letter.id} masked PII ${JSON.stringify(masked.counts)}`);

    let result;
    try {
      result = await completeStructured(
        this.llm,
        {
          schemaName: "LetterAnalysis",
          jsonSchema: jsonSchemaFor(letterAnalysisJsonSchema, "LetterAnalysis"),
          system: ANALYSIS_SYSTEM,
          user: analysisUserPrompt(masked.text),
          letterText: masked.text,
        },
        LetterAnalysisSchema,
        (data) =>
          findUnverifiedQuotes(data, [ocrText, masked.text]).map(
            (p) => `${p}: not found verbatim in the letter text`,
          ),
      );
    } catch (e) {
      if (e instanceof InvalidLlmOutputError) {
        // Not retryable: the same input would fail the same way (AC4.1).
        this.logger.warn(`letter ${letter.id} analysis invalid after repair`);
        await this.letters.setStatus(letter.id, "FAILED", "ANALYSIS_INVALID_OUTPUT");
        return;
      }
      throw e;
    }

    const analysis = this.finalise(result.data, letter.ocrConfidence);
    const rules = applyUrgencyRules(analysis, todayInGermany(this.clock.now()));
    analysis.urgency = rules.urgency;

    const exists = await this.prisma.letter.count({ where: { id: letter.id } });
    if (!exists) return;
    await this.prisma.$transaction([
      this.prisma.analysis.upsert({
        where: { letterId: letter.id },
        create: {
          letterId: letter.id,
          schemaVersion: SCHEMA_VERSION,
          data: analysis,
          model: result.model,
          promptVersion: PROMPT_VERSION,
        },
        update: {
          schemaVersion: SCHEMA_VERSION,
          data: analysis,
          model: result.model,
          promptVersion: PROMPT_VERSION,
        },
      }),
      this.prisma.letter.update({
        where: { id: letter.id },
        data: {
          status: "READY",
          failureReason: null,
          senderName: analysis.sender.name,
          category: analysis.sender.category,
          urgency: analysis.urgency,
          nextDeadline: rules.nextDeadline ? new Date(`${rules.nextDeadline}T00:00:00Z`) : null,
        },
      }),
    ]);
    this.logger.log(
      `letter ${letter.id} READY (urgency ${analysis.urgency}${result.repaired ? ", repaired" : ""})`,
    );
    if (job.explainLang)
      await this.queues.enqueueExplain({ letterId: letter.id, language: job.explainLang });
  }

  /** AC3.2: low OCR confidence is surfaced as a warning regardless of what the model said. */
  finalise(data: LetterAnalysis, ocrConfidence: number | null): LetterAnalysis {
    const warnings = new Set<LetterAnalysis["warnings"][number]>(data.warnings);
    if (ocrConfidence !== null && ocrConfidence < LOW_OCR_CONFIDENCE_THRESHOLD)
      warnings.add("LOW_OCR_CONFIDENCE");
    return { ...data, warnings: [...warnings] };
  }
}
