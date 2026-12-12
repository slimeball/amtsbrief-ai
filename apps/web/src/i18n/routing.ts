import { defineRouting } from "next-intl/routing";

/**
 * Locale-free URLs (/login, /letters/…) as agreed in e2e/tests/support/contract.ts.
 * The locale comes from the NEXT_LOCALE cookie, falling back to Accept-Language, then "en".
 */
export const routing = defineRouting({
  locales: ["en", "de", "zh"],
  defaultLocale: "en",
  localePrefix: "never",
});

export type AppLocale = (typeof routing.locales)[number];
