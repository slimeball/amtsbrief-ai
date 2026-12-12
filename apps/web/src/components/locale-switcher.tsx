"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { routing, type AppLocale } from "@/i18n/routing";

/** URLs carry no locale prefix, so we persist the choice in the next-intl cookie and re-render. */
export function LocaleSwitcher() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();

  function onChange(next: AppLocale) {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {t("Common.languageLabel")}
      </label>
      <select
        id={id}
        value={locale}
        disabled={pending}
        onChange={(e) => onChange(e.target.value as AppLocale)}
        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      >
        {routing.locales.map((l) => (
          <option key={l} value={l} lang={l}>
            {t(`Locale.${l}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
