import { z } from "zod";
import {
  FailureReason,
  LetterCategory,
  LetterStatus,
  UiLocale,
  Urgency,
  IsoDate,
} from "./schemas/common.js";
import { LetterAnalysisSchema } from "./schemas/letter-analysis.js";

export const UserDto = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  uiLocale: UiLocale,
  createdAt: z.string().datetime(),
});
export type UserDto = z.infer<typeof UserDto>;

export const RegisterRequest = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
  uiLocale: UiLocale.optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequest>;
export const LoginRequest = z.object({ email: z.string().email(), password: z.string().min(1) });
export type LoginRequest = z.infer<typeof LoginRequest>;

export const LetterSummaryDto = z.object({
  id: z.string().uuid(),
  status: LetterStatus,
  originalName: z.string(),
  senderName: z.string().nullable(),
  category: LetterCategory.nullable(),
  urgency: Urgency.nullable(),
  nextDeadline: IsoDate.nullable(),
  createdAt: z.string().datetime(),
});
export type LetterSummaryDto = z.infer<typeof LetterSummaryDto>;

export const LetterDetailDto = LetterSummaryDto.extend({
  failureReason: FailureReason.nullable(),
  mimeType: z.string(),
  pageCount: z.number().int().nullable(),
  ocrText: z.string().nullable(),
  ocrConfidence: z.number().min(0).max(100).nullable(),
  analysis: LetterAnalysisSchema.nullable(),
});
export type LetterDetailDto = z.infer<typeof LetterDetailDto>;

export const LetterListResponse = z.object({
  items: z.array(LetterSummaryDto),
  nextCursor: z.string().nullable(),
});

/** 202 body of GET /letters/:id/explanations/:lang while not ready yet. */
export const GeneratingResponse = z.object({ status: z.literal("GENERATING") });
export type GeneratingResponse = z.infer<typeof GeneratingResponse>;

export const ApiErrorCode = z.enum([
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "INVALID_CREDENTIALS",
  "EMAIL_TAKEN",
  "RATE_LIMITED",
  "FILE_REQUIRED",
  "FILE_TOO_LARGE",
  "UNSUPPORTED_TYPE",
  "TOO_MANY_PAGES",
  "NOT_FOUND",
  "LETTER_NOT_FOUND",
  "LETTER_NOT_READY",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ApiErrorCode,
    message: z.string(),
    details: z.record(z.unknown()).optional(),
  }),
});

export type ApiError = z.infer<typeof ApiError>;

export const UPLOAD_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  maxPages: 5,
  mimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/heif"] as const,
} as const;
