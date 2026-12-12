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
  404: "LETTER_NOT_FOUND",
  413: "FILE_TOO_LARGE",
  415: "UNSUPPORTED_TYPE",
  429: "RATE_LIMITED",
};

/** Renders every error as `{ error: { code, message, details? } }` (docs/api.md). Never leaks stack traces. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, body] = this.toBody(exception);
    if (status >= 500) {
      // Log the error type and message only: request bodies may contain letter content.
      this.logger.error(
        exception instanceof Error ? `${exception.name}: ${exception.message}` : "Unknown error",
      );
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
