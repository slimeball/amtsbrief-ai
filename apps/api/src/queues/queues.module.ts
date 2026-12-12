import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import type { Env } from "../config/env.js";
import { APP_ENV } from "../config/tokens.js";
import { BullmqPipelineQueues } from "./bullmq-pipeline-queues.js";
import { ANALYZE_QUEUE, MAINTENANCE_QUEUE, OCR_QUEUE, PipelineQueues } from "./queues.js";

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [APP_ENV],
      useFactory: (env: Env) => ({
        connection: { url: env.REDIS_URL, maxRetriesPerRequest: null },
      }),
    }),
    BullModule.registerQueue(
      { name: OCR_QUEUE },
      { name: ANALYZE_QUEUE },
      { name: MAINTENANCE_QUEUE },
    ),
  ],
  providers: [{ provide: PipelineQueues, useClass: BullmqPipelineQueues }],
  exports: [PipelineQueues, BullModule],
})
export class QueuesModule {}
