import {
  PipelineQueues,
  type AnalyzeJob,
  type ExplainJob,
  type OcrJob,
} from "../src/queues/queues.js";

export class FakeQueues extends PipelineQueues {
  ocr: OcrJob[] = [];
  analyze: AnalyzeJob[] = [];
  explain: ExplainJob[] = [];
  enqueueOcr(job: OcrJob) {
    this.ocr.push(job);
    return Promise.resolve();
  }
  enqueueAnalyze(job: AnalyzeJob) {
    this.analyze.push(job);
    return Promise.resolve();
  }
  enqueueExplain(job: ExplainJob) {
    if (!this.explain.some((j) => j.letterId === job.letterId && j.language === job.language))
      this.explain.push(job);
    return Promise.resolve();
  }
  ping() {
    return Promise.resolve();
  }
}
