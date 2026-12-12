import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LetterList } from "@/components/letter-list";
import { RequireAuth } from "@/components/require-auth";
import type { AppLocale } from "@/i18n/routing";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "Letters" });
  return { title: t("title") };
}

export default async function LettersPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("Letters");
  return (
    <RequireAuth>
      <h1 className="mb-6 text-2xl font-bold">{t("title")}</h1>
      <LetterList />
    </RequireAuth>
  );
}
