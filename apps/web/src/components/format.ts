"use client";

import { useFormatter, useLocale, useNow } from "next-intl";
import { daysUntil, parseIsoDate } from "@/lib/dates";

/** Locale-aware date/money helpers built on next-intl's formatter. */
export function useFormatters() {
  const format = useFormatter();
  const locale = useLocale();
  const now = useNow({ updateInterval: 60_000 });
  return {
    date: (iso: string) => format.dateTime(parseIsoDate(iso), { dateStyle: "medium" }),
    dateTime: (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" }),
    relativeDays: (iso: string) =>
      new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(daysUntil(iso, now), "day"),
    money: (cents: number, currency: string) =>
      format.number(cents / 100, { style: "currency", currency }),
    daysUntil: (iso: string) => daysUntil(iso, now),
  };
}
