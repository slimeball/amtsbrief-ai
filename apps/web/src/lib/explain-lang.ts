import type { ExplainLang, UiLocale } from "@amtsbrief/shared";

export const EXPLAIN_LANGS: readonly ExplainLang[] = ["en", "zh", "de_simple"];

/** AC5.1: the default explanation language follows the UI language. */
export function defaultExplainLang(locale: UiLocale): ExplainLang {
  return locale === "de" ? "de_simple" : locale;
}

/** BCP 47 tag for rendering explanation text with the right `lang` attribute. */
export function explainLangTag(lang: ExplainLang): string {
  return lang === "de_simple" ? "de" : lang;
}
