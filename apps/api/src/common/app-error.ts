import { HttpException, type HttpStatus } from "@nestjs/common";

/** Machine-readable error codes used in `{ error: { code } }` responses (docs/api.md). */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "EMAIL_TAKEN"
  | "RATE_LIMITED"
  | "LETTER_NOT_FOUND"
  | "LETTER_NOT_READY"
  | "FILE_REQUIRED"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_TYPE"
  | "TOO_MANY_PAGES"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

/** Domain error that the global filter renders in the unified error shape. */
export class AppError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message, status);
  }
}
