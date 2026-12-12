import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/routing";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("Home");
  return (
    <section className="flex max-w-2xl flex-col gap-6 py-8">
      <h1 className="text-3xl font-bold sm:text-4xl">{t("title")}</h1>
      <p className="text-lg text-muted-foreground">{t("lead")}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/register" className={buttonVariants({ size: "lg" })}>
          {t("ctaStart")}
        </Link>
        <Link href="/letters" className={buttonVariants({ size: "lg", variant: "outline" })}>
          {t("ctaLetters")}
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">{t("privacy")}</p>
    </section>
  );
}
