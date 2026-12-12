import type { Urgency } from "@amtsbrief/shared";
import { AlertOctagon, AlertTriangle, Info, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Colour pairs meet 4.5:1 contrast. Colour is never the only signal: icon + text are always shown (WCAG 1.4.1). */
const STYLES: Record<Urgency, { className: string; Icon: typeof Info }> = {
  LOW: { className: "border-green-700 bg-green-50 text-green-900", Icon: CircleCheck },
  MEDIUM: { className: "border-amber-700 bg-amber-50 text-amber-950", Icon: Info },
  HIGH: { className: "border-orange-700 bg-orange-100 text-orange-950", Icon: AlertTriangle },
  CRITICAL: { className: "border-red-800 bg-red-700 text-white", Icon: AlertOctagon },
};

export function UrgencyBadge({ urgency, className }: { urgency: Urgency; className?: string }) {
  const t = useTranslations("Urgency");
  const { className: tone, Icon } = STYLES[urgency];
  return (
    <span
      data-testid="urgency-badge"
      data-urgency={urgency}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        tone,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {t("label", { level: t(urgency) })}
    </span>
  );
}
