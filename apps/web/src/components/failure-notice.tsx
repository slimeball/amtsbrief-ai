import { useTranslations } from "next-intl";
import { knownFailureReason } from "@/lib/failure-reason";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";

/** FAILED letters: translated explanation for known reason codes, raw text in <details> otherwise. */
export function FailureNotice({ reason }: { reason: string | null }) {
  const t = useTranslations();
  const known = knownFailureReason(reason);
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("Detail.failedTitle")}</AlertTitle>
      <AlertDescription>
        <p>{t("Detail.failedBody")}</p>
        {known && <p className="mt-1">{t(`FailureReason.${known}`)}</p>}
        {reason && !known && (
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer">{t("Detail.failureDetails")}</summary>
            <code lang="en" className="break-words">
              {reason}
            </code>
          </details>
        )}
      </AlertDescription>
    </Alert>
  );
}
