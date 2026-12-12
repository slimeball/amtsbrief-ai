"use client";

import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import { useMe } from "@/lib/api/queries";

/** Client-side guard: the API enforces auth (AC1.3); this only redirects signed-out users to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const t = useTranslations("Common");
  const me = useMe();
  const router = useRouter();
  const signedOut = me.isSuccess && me.data === null;

  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);

  if (me.data) return <>{children}</>;
  return (
    <p role="status" className="text-muted-foreground">
      {t("loading")}
    </p>
  );
}
