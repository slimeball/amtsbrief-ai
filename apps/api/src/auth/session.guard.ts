import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  createParamDecorator,
} from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../common/app-error.js";
import { SESSION_COOKIE } from "./auth.constants.js";
import { AuthService } from "./auth.service.js";

export interface AuthedRequest extends Request {
  userId: string;
}

/** Requires a valid `ab_session` JWT cookie; attaches `userId` to the request. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    const userId = await this.auth.verifyToken(cookies?.[SESSION_COOKIE]);
    if (!userId) throw new AppError("UNAUTHENTICATED", HttpStatus.UNAUTHORIZED, "Please sign in.");
    req.userId = userId;
    return true;
  }
}

export const CurrentUserId = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  return ctx.switchToHttp().getRequest<AuthedRequest>().userId;
});
