import type { INestApplication } from "@nestjs/common";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/bootstrap.js";
import { parseEnv, type Env } from "../src/config/env.js";
import { APP_ENV } from "../src/config/tokens.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { FakePrisma } from "./fake-prisma.js";

export const testEnv: Env = parseEnv({
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
  S3_BUCKET: "test-bucket",
  S3_ACCESS_KEY_ID: "test",
  S3_SECRET_ACCESS_KEY: "test",
  JWT_SECRET: "test-secret-test-secret-test-secret-123",
  COOKIE_SECURE: "true",
});

export interface TestApp {
  app: INestApplication;
  prisma: FakePrisma;
}

/** Boots the real AppModule with infrastructure (DB, Redis, S3) swapped for in-memory fakes. */
export async function createTestApp(customise?: (b: TestingModuleBuilder) => TestingModuleBuilder): Promise<TestApp> {
  const prisma = new FakePrisma();
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_ENV)
    .useValue(testEnv)
    .overrideProvider(PrismaService)
    .useValue(prisma);
  if (customise) builder = customise(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  configureApp(app, testEnv);
  await app.init();
  return { app, prisma };
}

export function sessionCookie(res: { headers: Record<string, unknown> }): string {
  const cookies = res.headers["set-cookie"] as string[] | undefined;
  const c = cookies?.find((x) => x.startsWith("ab_session="));
  if (!c) throw new Error("no session cookie");
  return c.split(";")[0]!;
}
