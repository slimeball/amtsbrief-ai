import type { FailureReason } from "@amtsbrief/shared";
import type {
  LetterAnalysis,
  LetterCategory,
  LetterDetailDto,
  LetterSummaryDto,
} from "@amtsbrief/shared";
import type { Analysis, Letter } from "@prisma/client";

const isoDate = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

export function toSummary(l: Letter): LetterSummaryDto {
  return {
    id: l.id,
    status: l.status,
    originalName: l.originalName,
    senderName: l.senderName,
    category: (l.category as LetterCategory | null) ?? null,
    urgency: l.urgency,
    nextDeadline: isoDate(l.nextDeadline),
    createdAt: l.createdAt.toISOString(),
  };
}

export function toDetail(l: Letter & { analysis: Analysis | null }): LetterDetailDto {
  return {
    ...toSummary(l),
    failureReason: l.failureReason as FailureReason | null,
    mimeType: l.mimeType,
    pageCount: l.pageCount,
    ocrText: l.ocrText,
    ocrConfidence: l.ocrConfidence,
    analysis: (l.analysis?.data as LetterAnalysis | undefined) ?? null,
  };
}
