import { ApiErrorCode } from "@amtsbrief/shared";
import type { useTranslations } from "next-intl";
import type de from "../../../messages/de.json";
import type en from "../../../messages/en.json";
import type zh from "../../../messages/zh.json";

/** Client-side failures that have no API code: network failure and responses that break the contract. */
export const CLIENT_ERROR_CODES = ["NETWORK_ERROR", "INVALID_RESPONSE"] as const;
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];

/** Every key under the `Errors` message namespace; messages/*.json must be exhaustive over this union. */
export type ErrorMessageKey = ApiErrorCode | ClientErrorCode | "UNKNOWN";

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

const STATUS_FALLBACK: Record<number, ApiErrorCode> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHENTICATED",
  404: "LETTER_NOT_FOUND",
  413: "FILE_TOO_LARGE",
  415: "UNSUPPORTED_TYPE",
  422: "TOO_MANY_PAGES",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  502: "INTERNAL_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

const isKnownCode = (code: string): code is ApiErrorCode | ClientErrorCode =>
  (ApiErrorCode.options as readonly string[]).includes(code) ||
  (CLIENT_ERROR_CODES as readonly string[]).includes(code);

/** A 401 that means "session missing/expired" (as opposed to wrong credentials on login). */
export function isSessionExpired(error: unknown): boolean {
  return (
    error instanceof ApiRequestError && error.status === 401 && error.code !== "INVALID_CREDENTIALS"
  );
}

/** Maps an error to the message key under the `Errors` namespace. */
export function errorMessageKey(error: unknown): ErrorMessageKey {
  if (!(error instanceof ApiRequestError)) return "UNKNOWN";
  if (isKnownCode(error.code)) return error.code;
  return STATUS_FALLBACK[error.status] ?? "UNKNOWN";
}

export function translateError(
  t: ReturnType<typeof useTranslations<"Errors">>,
  error: unknown,
): string {
  return t(errorMessageKey(error));
}

// Compile-time guard: the "Errors" message namespace of every locale must contain exactly the
// keys of ErrorMessageKey (every ApiErrorCode + client-only codes + UNKNOWN). Adding a code to
// @amtsbrief/shared without translating it (or leaving a stale key) fails `pnpm typecheck`.
type SameKeys<A, B> = [keyof A] extends [keyof B]
  ? [keyof B] extends [keyof A]
    ? true
    : false
  : false;
type Expect<T extends true> = T;
type ErrorMessages = Record<ErrorMessageKey, string>;
export type ErrorMessagesAreExhaustive = [
  Expect<SameKeys<typeof en.Errors, ErrorMessages>>,
  Expect<SameKeys<typeof de.Errors, ErrorMessages>>,
  Expect<SameKeys<typeof zh.Errors, ErrorMessages>>,
];

/** Transient failures where retrying the same request may succeed (network, 5xx, 503, 429). */
export function isRetryableError(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return false;
  return error.status === 0 || error.status === 429 || error.status >= 500;
}
