import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { AiModule } from "./ai/ai.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { AppThrottlerGuard } from "./auth/throttler.guard.js";
import { ErrorFilter } from "./common/error.filter.js";
import { ConfigModule } from "./config/config.module.js";
import { HealthModule } from "./health/health.module.js";
import { LettersModule } from "./letters/letters.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProcessingModule } from "./processing/processing.module.js";
import { QueuesModule } from "./queues/queues.module.js";
import { StorageModule } from "./storage/storage.module.js";

/** HTTP API without queue infrastructure; tests compose this with in-memory fakes. */
@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    StorageModule,
    AiModule,
    // In-memory throttling is fine for one API instance; use Redis storage when scaling out.
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 120 }]),
    AuthModule,
    LettersModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class HttpAppModule {}

@Module({ imports: [HttpAppModule, QueuesModule, ProcessingModule] })
export class AppModule {}
