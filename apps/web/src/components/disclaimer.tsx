import { Scale } from "lucide-react";
import { useTranslations } from "next-intl";

export function Disclaimer() {
  const t = useTranslations("Disclaimer");
  return (
    <aside
      data-testid="disclaimer"
      aria-labelledby="disclaimer-title"
      className="flex gap-3 rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <Scale aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div>
        <p id="disclaimer-title" className="font-semibold">
          {t("title")}
        </p>
        <p>{t("body")}</p>
      </div>
    </aside>
  );
}
