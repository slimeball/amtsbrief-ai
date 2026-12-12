import type { INestApplication } from "@nestjs/common";
import type { Env } from "./config/env.js";

export const API_PREFIX = "api/v1";

/** HTTP-level setup shared by main.ts and the HTTP tests, so tests exercise the real pipeline. */
export function configureApp(app: INestApplication, env: Env): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({ origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()), credentials: true });
}
