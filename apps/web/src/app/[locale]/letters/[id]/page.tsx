import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LetterDetail } from "@/components/letter-detail";
import { RequireAuth } from "@/components/require-auth";
import type { AppLocale } from "@/i18n/routing";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "Detail" });
  return { title: t("explanationHeading") };
}

export default async function LetterPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale as AppLocale);
  return (
    <RequireAuth>
      <LetterDetail id={id} />
    </RequireAuth>
  );
}
