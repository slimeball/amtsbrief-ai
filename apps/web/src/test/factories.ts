import type { LetterDetailDto, LetterStatus } from "@amtsbrief/shared";
import { SAMPLE_ANALYSIS, SAMPLE_OCR_TEXT } from "@/mocks/fixtures";

/** A READY letter detail built from the fabricated fixture; override fields per test. */
export function letterDetail(
  status: LetterStatus = "READY",
  overrides: Partial<LetterDetailDto> = {},
): LetterDetailDto {
  const ready = status === "READY";
  return {
    id: "00000000-0000-4000-8000-0000000000a1",
    status,
    originalName: "finanzamt-fabricated-01.pdf",
    senderName: ready ? SAMPLE_ANALYSIS.sender.name : null,
    category: ready ? SAMPLE_ANALYSIS.sender.category : null,
    urgency: ready ? SAMPLE_ANALYSIS.urgency : null,
    nextDeadline: ready ? "2026-12-18" : null,
    createdAt: "2026-12-12T10:00:00.000Z",
    failureReason: null,
    mimeType: "application/pdf",
    pageCount: 1,
    ocrText: ready ? SAMPLE_OCR_TEXT : null,
    ocrConfidence: ready ? 91 : null,
    analysis: ready ? SAMPLE_ANALYSIS : null,
    ...overrides,
  };
}
