import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import type { Redis } from "ioredis";
import {
  ANALYZE_QUEUE,
  type AnalyzeJob,
  type ExplainJob,
  OCR_QUEUE,
  type OcrJob,
  PIPELINE_JOB_OPTIONS,
  PipelineQueues,
} from "./queues.js";

const EXPLAIN_LANGS = ["en", "zh", "de_simple"] as const;
const REMOVE_TIMEOUT_MS = 3_000;

@Injectable()
export class BullmqPipelineQueues extends PipelineQueues {
  constructor(
    @InjectQueue(OCR_QUEUE) private readonly ocr: Queue,
    @InjectQueue(ANALYZE_QUEUE) private readonly analyze: Queue,
  ) {
    super();
  }

  async enqueueOcr(job: OcrJob): Promise<void> {
    await this.ocr.add("ocr", job, { ...PIPELINE_JOB_OPTIONS, jobId: job.letterId });
  }

  async enqueueAnalyze(job: AnalyzeJob): Promise<void> {
    await this.analyze.add("analyze", job, {
      ...PIPELINE_JOB_OPTIONS,
      jobId: `analyze-${job.letterId}`,
    });
  }

  async enqueueExplain(job: ExplainJob): Promise<void> {
    const jobId = `explain-${job.letterId}-${job.language}`;
    const existing = await this.analyze.getJob(jobId);
    // A failed job with the same id would block re-adding; clear it so the user can retry.
    if (existing && (await existing.isFailed())) await existing.remove();
    await this.analyze.add("explain", job, { ...PIPELINE_JOB_OPTIONS, attempts: 3, jobId });
  }

  async removeLetterJobs(letterId: string): Promise<void> {
    const ids: [Queue, string][] = [
      [this.ocr, letterId],
      [this.analyze, `analyze-${letterId}`],
      ...EXPLAIN_LANGS.map((l): [Queue, string] => [this.analyze, `explain-${letterId}-${l}`]),
    ];
    const work = Promise.all(
      ids.map(async ([queue, id]) => {
        try {
          await queue.remove(id);
        } catch {
          // Locked by an active worker: it will notice the deleted letter and stop.
        }
      }),
    );
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, REMOVE_TIMEOUT_MS);
      timer.unref();
    });
    await Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }

  async ping(): Promise<void> {
    const client = (await this.ocr.client) as unknown as Redis;
    await client.ping();
  }
}
