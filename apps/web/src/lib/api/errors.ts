import type { useTranslations } from "next-intl";

/** Error codes the UI has copy for. Unknown codes fall back by HTTP status. */
export const KNOWN_ERROR_CODES = [
  "EMAIL_TAKEN",
  "INVALID_CREDENTIALS",
  "RATE_LIMITED",
  "FILE_TOO_LARGE",
  "UNSUPPORTED_TYPE",
  "TOO_MANY_PAGES",
  "LETTER_NOT_FOUND",
  "UNAUTHENTICATED",
  "VALIDATION_ERROR",
  "NETWORK_ERROR",
  "INVALID_RESPONSE",
] as const;
export type KnownErrorCode = (typeof KNOWN_ERROR_CODES)[number];

/** Any failed API call, normalised to the docs/api.md error shape. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const STATUS_FALLBACK: Record<number, KnownErrorCode> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHENTICATED",
  404: "LETTER_NOT_FOUND",
  413: "FILE_TOO_LARGE",
  415: "UNSUPPORTED_TYPE",
  422: "TOO_MANY_PAGES",
  429: "RATE_LIMITED",
};

/** Maps an error to the message key under the `Errors` namespace. */
export function errorMessageKey(error: unknown): KnownErrorCode | "UNKNOWN" {
  if (!(error instanceof ApiRequestError)) return "UNKNOWN";
  if ((KNOWN_ERROR_CODES as readonly string[]).includes(error.code))
    return error.code as KnownErrorCode;
  return STATUS_FALLBACK[error.status] ?? "UNKNOWN";
}

export function translateError(
  t: ReturnType<typeof useTranslations<"Errors">>,
  error: unknown,
): string {
  return t(errorMessageKey(error));
}
