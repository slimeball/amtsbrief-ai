"use client";

import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import { translateError } from "@/lib/api/errors";
import { useMe } from "@/lib/api/queries";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";

/**
 * Client-side guard: the API enforces auth (AC1.3). Only a definite 401 (useMe resolves to null)
 * redirects to /login; network errors and 5xx show an error state with a retry button.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const t = useTranslations("Common");
  const tErr = useTranslations("Errors");
  const me = useMe();
  const router = useRouter();
  const signedOut = me.isSuccess && me.data === null;

  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);

  if (me.data) return <>{children}</>;

  if (me.isError) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {t("sessionCheckFailed")} {translateError(tErr, me.error)}
          </span>
          <Button variant="outline" size="sm" disabled={me.isFetching} onClick={() => me.refetch()}>
            {t("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <p role="status" className="text-muted-foreground">
      {t("loading")}
    </p>
  );
}
