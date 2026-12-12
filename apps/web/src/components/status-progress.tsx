import type { LetterStatus } from "@amtsbrief/shared";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const STEPS = [
  "UPLOADED",
  "OCR_PROCESSING",
  "ANALYZING",
  "READY",
] as const satisfies readonly LetterStatus[];

/**
 * Visual step list plus a polite live region, so screen-reader users hear each
 * transition while the page polls (UPLOADED → OCR_PROCESSING → ANALYZING → READY | FAILED).
 */
export function StatusProgress({ status }: { status: LetterStatus }) {
  const t = useTranslations();
  const currentIndex = status === "FAILED" ? -1 : STEPS.indexOf(status);

  return (
    <div>
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {t("Detail.statusAnnouncement", { status: t(`Status.${status}`) })}
      </p>
      {status !== "FAILED" && (
        <ol aria-label={t("Detail.stepsLabel")} className="flex flex-wrap gap-2 text-sm">
          {STEPS.map((step, index) => {
            const done = index < currentIndex || status === "READY";
            const current = index === currentIndex && status !== "READY";
            return (
              <li
                key={step}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-1 rounded-md border px-2 py-1",
                  done && "border-green-600 text-green-900",
                  current && "border-primary font-semibold text-primary",
                  !done && !current && "text-muted-foreground",
                )}
              >
                {done && <Check aria-hidden="true" className="size-4" />}
                {current && (
                  <span
                    aria-hidden="true"
                    className="size-2 animate-pulse rounded-full bg-primary"
                  />
                )}
                {t(`Status.${step}`)}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
