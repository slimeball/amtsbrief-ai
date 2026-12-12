import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import type { Response } from "express";
import type { ApiError, ApiErrorCode } from "@amtsbrief/shared";
import { AppError } from "./app-error.js";

type ErrorBody = ApiError;

/** Fallback codes for framework-raised HttpExceptions (the contract has no generic 404; unknown routes reuse the only 404 code). */
const STATUS_CODES: Partial<Record<number, ApiErrorCode>> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHENTICATED",
  404: "NOT_FOUND",
  413: "FILE_TOO_LARGE",
  415: "UNSUPPORTED_TYPE",
  429: "RATE_LIMITED",
};

/** Safe log summary for 5xx: error class + code + request id, no message or parameters. */
export function describeError(exception: unknown, host?: ArgumentsHost): string {
  if (!(exception instanceof Error)) return "Unknown error";
  const code = (exception as { code?: unknown }).code;
  const req = host
    ?.switchToHttp()
    .getRequest<{ id?: unknown; headers?: Record<string, unknown> }>();
  const headerId = req?.headers?.["x-request-id"];
  const requestId =
    typeof req?.id === "string" ? req.id : typeof headerId === "string" ? headerId : undefined;
  return [
    exception.name,
    typeof code === "string" ? `code=${code}` : undefined,
    requestId ? `requestId=${requestId.slice(0, 64)}` : undefined,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Renders every error as `{ error: { code, message, details? } }` (docs/api.md). Never leaks stack traces. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, body] = this.toBody(exception);
    if (status >= 500) {
      // Never log the message: Prisma messages embed query arguments (ids, cursor values, letter
      // content). Only the error class, Prisma code and request id are safe (review S2).
      this.logger.error(describeError(exception, host));
    }
    res.status(status).json(body);
  }

  private toBody(exception: unknown): [number, ErrorBody] {
    if (exception instanceof AppError) {
      const status = exception.getStatus();
      return [
        status,
        {
          error: {
            code: exception.code,
            message: exception.message,
            ...(exception.details ? { details: exception.details } : {}),
          },
        },
      ];
    }
    if (exception instanceof ThrottlerException) {
      return [
        429,
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many requests. Please try again in a minute.",
          },
        },
      ];
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      // Multer's size limit surfaces as PayloadTooLargeException.
      const message = status === 413 ? "File exceeds the 10 MB limit." : exception.message;
      return [
        status,
        {
          error: {
            code: STATUS_CODES[status] ?? (status >= 500 ? "INTERNAL_ERROR" : "VALIDATION_ERROR"),
            message,
          },
        },
      ];
    }
    return [
      HttpStatus.INTERNAL_SERVER_ERROR,
      { error: { code: "INTERNAL_ERROR", message: "Something went wrong." } },
    ];
  }
}
