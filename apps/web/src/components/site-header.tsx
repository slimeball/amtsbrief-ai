"use client";

import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useLogout, useMe } from "@/lib/api/queries";
import { LocaleSwitcher } from "./locale-switcher";
import { Button } from "./ui/button";

export function SiteHeader() {
  const t = useTranslations();
  const me = useMe();
  const logout = useLogout();
  const router = useRouter();
  const user = me.data;

  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="text-lg font-bold text-primary">
          {t("Common.appName")}
        </Link>
        <nav aria-label={t("Nav.mainLabel")} className="flex flex-wrap items-center gap-2">
          {user ? (
            <>
              <Link
                href="/letters"
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                {t("Nav.letters")}
              </Link>
              <Button
                variant="ghost"
                size="sm"
                disabled={logout.isPending}
                onClick={() => logout.mutate(undefined, { onSuccess: () => router.push("/login") })}
              >
                {t("Nav.logout")}
              </Button>
            </>
          ) : me.isSuccess ? (
            <>
              <Link
                href="/login"
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                {t("Nav.login")}
              </Link>
              <Link
                href="/register"
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                {t("Nav.register")}
              </Link>
            </>
          ) : null}
          <LocaleSwitcher />
        </nav>
      </div>
      {logout.isError && (
        <p role="alert" className="mx-auto max-w-5xl px-4 pb-3 text-sm text-destructive">
          {t("Nav.logoutFailed")}
        </p>
      )}
    </header>
  );
}
