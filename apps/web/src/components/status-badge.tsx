import type { LetterStatus } from "@amtsbrief/shared";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const TONE: Record<LetterStatus, string> = {
  UPLOADED: "border-slate-400 bg-slate-50 text-slate-900",
  OCR_PROCESSING: "border-blue-400 bg-blue-50 text-blue-950",
  ANALYZING: "border-indigo-400 bg-indigo-50 text-indigo-950",
  READY: "border-green-600 bg-green-50 text-green-900",
  FAILED: "border-red-600 bg-red-50 text-red-900",
};

export function StatusBadge({ status }: { status: LetterStatus }) {
  const t = useTranslations("Status");
  return (
    <span
      data-testid="status-badge"
      data-status={status}
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        TONE[status],
      )}
    >
      {t(status)}
    </span>
  );
}
