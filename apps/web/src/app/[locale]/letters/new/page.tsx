import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { RequireAuth } from "@/components/require-auth";
import { UploadForm } from "@/components/upload-form";
import type { AppLocale } from "@/i18n/routing";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "Upload" });
  return { title: t("title") };
}

export default async function UploadPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("Upload");
  return (
    <RequireAuth>
      <div className="max-w-2xl">
        <h1 className="mb-4 text-2xl font-bold">{t("title")}</h1>
        <UploadForm />
      </div>
    </RequireAuth>
  );
}
