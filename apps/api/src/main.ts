import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { configureApp } from "./bootstrap.js";
import { APP_ENV } from "./config/tokens.js";
import type { Env } from "./config/env.js";

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  const env = app.get<Env>(APP_ENV);
  configureApp(app, env);
  app.enableShutdownHooks();
  await app.listen(env.PORT);
  new Logger("Bootstrap").log(`API listening on :${env.PORT}/api/v1`);
}

void main();
