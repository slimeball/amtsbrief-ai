import { Global, Module } from "@nestjs/common";
import { parseEnv } from "./env.js";
import { APP_ENV } from "./tokens.js";

@Global()
@Module({
  providers: [{ provide: APP_ENV, useFactory: () => parseEnv(process.env) }],
  exports: [APP_ENV],
})
export class ConfigModule {}
