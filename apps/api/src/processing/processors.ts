import type { FailureReason } from "@amtsbrief/shared";
import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import type { Job, Queue } from "bullmq";
import { type BackgroundRetry, retryInBackground } from "../common/retry-in-background.js";
import { LettersService } from "../letters/letters.service.js";
import {
  ANALYZE_QUEUE,
  type AnalyzeJob,
  type ExplainJob,
  MAINTENANCE_QUEUE,
  OCR_QUEUE,
  type OcrJob,
  isFinalAttempt,
} from "../queues/queues.js";
import { AnalysisService } from "./analysis.service.js";
import { ExplanationService } from "./explanation.service.js";
import { OcrPipelineService } from "./ocr-pipeline.service.js";
import { RetentionService } from "./retention.service.js";

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let t: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error("timeout")), ms);
    t.unref();
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(t));
};

/** Marks a letter FAILED once BullMQ has exhausted all retries (AC3.3). Logs ids only. */
async function failAfterLastAttempt(
  letters: LettersService,
  logger: Logger,
  job: Job<{ letterId: string }> | undefined,
  reason: FailureReason,
  err: Error,
) {
  if (!job) return;
  logger.warn(
    `job ${job.name} for letter ${job.data.letterId} failed (attempt ${job.attemptsMade}): ${err.name}`,
  );
  if (isFinalAttempt(job)) await letters.setStatus(job.data.letterId, "FAILED", reason);
}

@Processor(OCR_QUEUE, { concurrency: 2 })
export class OcrProcessor extends WorkerHost {
  private readonly logger = new Logger(OcrProcessor.name);
  constructor(
    @Inject(OcrPipelineService) private readonly pipeline: OcrPipelineService,
    @Inject(LettersService) private readonly letters: LettersService,
  ) {
    super();
  }

  process(job: Job<OcrJob>): Promise<void> {
    return this.pipeline.run(job.data);
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job<OcrJob> | undefined, err: Error): Promise<void> {
    return failAfterLastAttempt(this.letters, this.logger, job, "OCR_FAILED", err);
  }
}

@Processor(ANALYZE_QUEUE, { concurrency: 4 })
export class AnalyzeProcessor extends WorkerHost {
  private readonly logger = new Logger(AnalyzeProcessor.name);
  constructor(
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
    @Inject(ExplanationService) private readonly explanations: ExplanationService,
    @Inject(LettersService) private readonly letters: LettersService,
  ) {
    super();
  }

  process(job: Job<AnalyzeJob | ExplainJob>): Promise<void> {
    return job.name === "explain"
      ? this.explanations.generate(job.data as ExplainJob)
      : this.analysis.run(job.data as AnalyzeJob);
  }

  @OnWorkerEvent("failed")
  async onFailed(job: Job<AnalyzeJob> | undefined, err: Error): Promise<void> {
    // A failed explanation must not fail an already analysed letter.
    if (job?.name === "explain") {
      this.logger.warn(`explanation job for letter ${job.data.letterId} failed: ${err.name}`);
      return;
    }
    await failAfterLastAttempt(this.letters, this.logger, job, "ANALYSIS_FAILED", err);
  }
}

@Processor(MAINTENANCE_QUEUE)
export class MaintenanceProcessor extends WorkerHost implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject(RetentionService) private readonly retention: RetentionService,
    @InjectQueue(MAINTENANCE_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  private readonly logger = new Logger(MaintenanceProcessor.name);
  private scheduling?: BackgroundRetry;

  /**
   * Daily at 03:00 Berlin time. upsert keeps exactly one schedule across restarts and replicas.
   * Runs in the background with retry so an unreachable Redis never blocks startup (docs/api.md);
   * /health reports redis "down" meanwhile.
   */
  onModuleInit(): void {
    this.scheduling = retryInBackground(
      // While Redis is unreachable ioredis queues the command instead of failing, so bound each attempt.
      () =>
        withTimeout(
          this.queue.upsertJobScheduler(
            "purge-failed-letters",
            { pattern: "0 3 * * *", tz: "Europe/Berlin" },
            { name: "purge-failed" },
          ),
          5_000,
        ),
      {
        onError: (err, attempt, next) =>
          this.logger.warn(
            `retention schedule not registered (attempt ${attempt}, retry in ${next} ms): ${err instanceof Error ? err.name : "error"}`,
          ),
        onSuccess: (attempts) => {
          if (attempts > 1)
            this.logger.log(`retention schedule registered after ${attempts} attempts`);
        },
      },
    );
  }

  onModuleDestroy(): void {
    this.scheduling?.stop();
  }

  async process(job: Job): Promise<void> {
    if (job.name === "purge-failed") await this.retention.purgeFailed();
  }
}
