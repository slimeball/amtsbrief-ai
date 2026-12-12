import { type INestApplication, RequestMethod } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import type { Env } from "./config/env.js";

export const API_PREFIX = "api/v1";

/** HTTP-level setup shared by main.ts and the HTTP tests, so tests exercise the real pipeline. */
export function configureApp(app: INestApplication, env: Env): void {
  const express = app as NestExpressApplication;
  if (env.TRUST_PROXY) express.set("trust proxy", 1);
  express.disable("x-powered-by");
  app.use(helmet());
  app.use(cookieParser());
  // /health stays at the root for container probes (docs/api.md).
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: "health", method: RequestMethod.GET }] });
  app.enableCors({ origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()), credentials: true });
}
