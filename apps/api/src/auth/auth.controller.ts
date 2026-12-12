import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { LoginRequest, RegisterRequest, type UserDto } from "@amtsbrief/shared";
import type { Response } from "express";
import { AppError } from "../common/app-error.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { APP_ENV } from "../config/tokens.js";
import type { Env } from "../config/env.js";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "./auth.constants.js";
import { AuthService, toUserDto } from "./auth.service.js";
import { CurrentUserId, SessionGuard } from "./session.guard.js";
import type { z } from "zod";

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  @Post("register")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async register(
    @Body(new ZodValidationPipe(RegisterRequest)) body: z.infer<typeof RegisterRequest>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserDto> {
    const user = await this.auth.register(body);
    this.setSession(res, await this.auth.issueToken(user));
    return toUserDto(user);
  }

  /** 5 attempts per minute per IP+email (see AppThrottlerGuard). */
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body(new ZodValidationPipe(LoginRequest)) body: z.infer<typeof LoginRequest>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserDto> {
    const user = await this.auth.login(body);
    this.setSession(res, await this.auth.issueToken(user));
    return toUserDto(user);
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Get("me")
  @UseGuards(SessionGuard)
  async me(@CurrentUserId() userId: string): Promise<UserDto> {
    const user = await this.auth.getUser(userId);
    // A valid token for a deleted account is treated like no session.
    if (!user) throw new AppError("UNAUTHENTICATED", HttpStatus.UNAUTHORIZED, "Please sign in.");
    return toUserDto(user);
  }

  private setSession(res: Response, token: string): void {
    res.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions(),
      maxAge: SESSION_TTL_SECONDS * 1000,
    });
  }

  private cookieOptions() {
    return { httpOnly: true, secure: this.env.COOKIE_SECURE, sameSite: "lax" as const, path: "/" };
  }
}
