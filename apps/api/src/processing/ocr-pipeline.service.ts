import { Inject, Injectable, Logger } from "@nestjs/common";
import { OcrProvider } from "../ai/ocr-provider.js";
import { LettersService } from "../letters/letters.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { type OcrJob, PipelineQueues } from "../queues/queues.js";
import { ObjectStorage } from "../storage/object-storage.js";
import { Rasterizer } from "./rasterizer.js";

/** F3: load original → rasterise (temp files only) → OCR → persist text + confidence → enqueue analysis. */
@Injectable()
export class OcrPipelineService {
  private readonly logger = new Logger(OcrPipelineService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ObjectStorage) private readonly storage: ObjectStorage,
    @Inject(OcrProvider) private readonly ocr: OcrProvider,
    @Inject(Rasterizer) private readonly rasterizer: Rasterizer,
    @Inject(LettersService) private readonly letters: LettersService,
    @Inject(PipelineQueues) private readonly queues: PipelineQueues,
  ) {}

  async run(job: OcrJob): Promise<void> {
    const letter = await this.prisma.letter.findUnique({ where: { id: job.letterId } });
    if (!letter) return; // deleted while queued
    if (!(await this.letters.setStatus(letter.id, "OCR_PROCESSING"))) return;

    let file: Buffer;
    try {
      file = await this.storage.get(letter.storageKey);
    } catch (err) {
      // Deleted mid-processing: the object is gone together with the row. Stop quietly.
      if (!(await this.prisma.letter.count({ where: { id: letter.id } }))) return;
      throw err;
    }
    const pages = this.ocr.needsImages ? await this.rasterizer.toPages(file, letter.mimeType) : [];
    const result = await this.ocr.recognize({ pages, originalName: letter.originalName });

    const updated = await this.prisma.letter.updateMany({
      where: { id: letter.id },
      data: { ocrText: result.text, ocrConfidence: result.confidence, status: "ANALYZING" },
    });
    if (updated.count === 0) return;
    this.logger.log(`letter ${letter.id} OCR done (confidence ${result.confidence.toFixed(1)})`);
    await this.queues.enqueueAnalyze({ letterId: letter.id, explainLang: job.explainLang });
  }
}
