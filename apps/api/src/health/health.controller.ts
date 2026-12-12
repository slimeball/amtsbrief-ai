import { Controller, Get, HttpStatus, Inject, Res } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service.js";
import { PipelineQueues } from "../queues/queues.js";
import { ObjectStorage } from "../storage/object-storage.js";

type Check = "ok" | "error";

const withTimeout = <T>(p: Promise<T>, ms = 2_000): Promise<T> =>
  Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);

/** GET /health at the root (excluded from /api/v1, docs/api.md). 503 when any dependency is down. */
@Controller("health")
@SkipThrottle()
export class HealthController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PipelineQueues) private readonly queues: PipelineQueues,
    @Inject(ObjectStorage) private readonly storage: ObjectStorage,
  ) {}

  @Get()
  async health(@Res({ passthrough: true }) res: Response) {
    const check = async (fn: () => Promise<unknown>): Promise<Check> => {
      try {
        await withTimeout(fn());
        return "ok";
      } catch {
        return "error";
      }
    };
    const [db, redis, storage] = await Promise.all([
      check(() => this.prisma.$queryRaw`SELECT 1`),
      check(() => this.queues.ping()),
      check(() => this.storage.ping()),
    ]);
    const ok = db === "ok" && redis === "ok" && storage === "ok";
    if (!ok) res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status: ok ? "ok" : "degraded", db, redis, storage };
  }
}
