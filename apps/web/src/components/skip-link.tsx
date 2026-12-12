import { getTranslations } from "next-intl/server";

export async function SkipLink() {
  const t = await getTranslations("Common");
  return (
    <a
      href="#main"
      className="sr-only rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
    >
      {t("skipToContent")}
    </a>
  );
}
