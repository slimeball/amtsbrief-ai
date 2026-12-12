import { z } from "zod";
import { LetterCategory, LetterStatus, UiLocale, Urgency, IsoDate } from "./schemas/common.js";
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
export const LoginRequest = z.object({ email: z.string().email(), password: z.string().min(1) });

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
  failureReason: z.string().nullable(),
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
  "LETTER_NOT_FOUND",
  "LETTER_NOT_READY",
  "INTERNAL_ERROR",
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
  mimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/heic"] as const,
} as const;
