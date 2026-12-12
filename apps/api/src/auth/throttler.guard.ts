import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Request } from "express";

/**
 * Tracks by client IP, plus the submitted email on auth routes, so credential stuffing against one
 * account is limited per (IP, email) as required by docs/api.md ("5/min per IP+email").
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const r = req as unknown as Request;
    const ip = r.ip ?? "unknown";
    const body = r.body as { email?: unknown } | undefined;
    const email =
      r.path.endsWith("/auth/login") && typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";
    return Promise.resolve(email ? `${ip}|${email}` : ip);
  }
}
