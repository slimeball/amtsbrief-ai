import { Global, type INestApplication, Module } from "@nestjs/common";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { HttpAppModule } from "../src/app.module.js";
import { configureApp } from "../src/bootstrap.js";
import { Clock, FixedClock } from "../src/common/clock.js";
import { parseEnv, type Env } from "../src/config/env.js";
import { APP_ENV } from "../src/config/tokens.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { PipelineQueues } from "../src/queues/queues.js";
import { ObjectStorage } from "../src/storage/object-storage.js";
import { FakePrisma } from "./fake-prisma.js";
import { FakeQueues } from "./fake-queues.js";
import { InMemoryStorage } from "./in-memory-storage.js";

export const testEnv: Env = parseEnv({
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
  S3_BUCKET: "test-bucket",
  S3_ACCESS_KEY_ID: "test",
  S3_SECRET_ACCESS_KEY: "test",
  JWT_SECRET: "test-secret-test-secret-test-secret-123",
  COOKIE_SECURE: "true",
});

/** samples/README.md reference date for urgency expectations. */
export const REFERENCE_DATE = new Date("2026-12-13T09:00:00Z");

export interface TestApp {
  app: INestApplication;
  prisma: FakePrisma;
  storage: InMemoryStorage;
  queues: FakeQueues;
}

/** Boots the real HTTP module graph with DB, Redis and S3 swapped for in-memory fakes. */
export async function createTestApp(
  customise?: (b: TestingModuleBuilder) => TestingModuleBuilder,
): Promise<TestApp> {
  const prisma = new FakePrisma();
  const storage = new InMemoryStorage();
  const queues = new FakeQueues();

  @Global()
  @Module({ providers: [{ provide: PipelineQueues, useValue: queues }], exports: [PipelineQueues] })
  class FakeQueuesModule {}

  let builder = Test.createTestingModule({ imports: [HttpAppModule, FakeQueuesModule] })
    .overrideProvider(APP_ENV)
    .useValue(testEnv)
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .overrideProvider(ObjectStorage)
    .useValue(storage)
    .overrideProvider(Clock)
    .useValue(new FixedClock(REFERENCE_DATE));
  if (customise) builder = customise(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  configureApp(app, testEnv);
  await app.init();
  return { app, prisma, storage, queues };
}

export function sessionCookie(res: { headers: Record<string, unknown> }): string {
  const cookies = res.headers["set-cookie"] as string[] | undefined;
  const c = cookies?.find((x) => x.startsWith("ab_session="));
  if (!c) throw new Error("no session cookie");
  return c.split(";")[0]!;
}
