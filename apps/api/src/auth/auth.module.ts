import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { APP_ENV } from "../config/tokens.js";
import type { Env } from "../config/env.js";
import { SESSION_TTL_SECONDS } from "./auth.constants.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { PasswordHasher } from "./password-hasher.js";
import { SessionGuard } from "./session.guard.js";

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [APP_ENV],
      useFactory: (env: Env) => ({
        secret: env.JWT_SECRET,
        signOptions: { algorithm: "HS256", expiresIn: SESSION_TTL_SECONDS },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordHasher, SessionGuard],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
