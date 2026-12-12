import { HttpException, type HttpStatus } from "@nestjs/common";
import type { ApiErrorCode } from "@amtsbrief/shared";

/** Domain error that the global filter renders in the unified error shape. */
export class AppError extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    status: HttpStatus,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message, status);
  }
}
