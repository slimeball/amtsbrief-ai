import type { FailureReason } from "@amtsbrief/shared";
import { useTranslations } from "next-intl";
import type de from "../../messages/de.json";
import type en from "../../messages/en.json";
import type zh from "../../messages/zh.json";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";

/** FAILED letters: translated explanation for the shared `FailureReason` code (null = no reason). */
export function FailureNotice({ reason }: { reason: FailureReason | null }) {
  const t = useTranslations();
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("Detail.failedTitle")}</AlertTitle>
      <AlertDescription>
        <p>{t("Detail.failedBody")}</p>
        {reason && <p className="mt-1">{t(`FailureReason.${reason}`)}</p>}
      </AlertDescription>
    </Alert>
  );
}

// Compile-time guard: the "FailureReason" namespace of every locale must match the shared enum
// exactly, so a new FailureReason without translations (or a stale key) fails `pnpm typecheck`.
type SameKeys<A, B> = [keyof A] extends [keyof B]
  ? [keyof B] extends [keyof A]
    ? true
    : false
  : false;
type Expect<T extends true> = T;
type FailureReasonMessages = Record<FailureReason, string>;
export type FailureReasonMessagesAreExhaustive = [
  Expect<SameKeys<typeof en.FailureReason, FailureReasonMessages>>,
  Expect<SameKeys<typeof de.FailureReason, FailureReasonMessages>>,
  Expect<SameKeys<typeof zh.FailureReason, FailureReasonMessages>>,
];
