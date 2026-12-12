"use client";

import type { ExplainLang } from "@amtsbrief/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { ApiRequestError, translateError } from "@/lib/api/errors";
import { useExplanation } from "@/lib/api/queries";
import { EXPLAIN_LANGS, explainLangTag } from "@/lib/explain-lang";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";

/** F5: switchable explanation language; each language is fetched once and cached (AC5.2). */
export function ExplanationPanel({
  letterId,
  lang,
  onLangChange,
}: {
  letterId: string;
  lang: ExplainLang;
  onLangChange: (lang: ExplainLang) => void;
}) {
  const t = useTranslations("Detail");
  const tLang = useTranslations("ExplainLang");
  const tErr = useTranslations("Errors");
  const tCommon = useTranslations("Common");
  const query = useExplanation(letterId, lang, true);
  const labelId = useId();
  // 409 LETTER_NOT_READY means the letter FAILED: it will never succeed, so don't offer a retry.
  const isFinal = query.error instanceof ApiRequestError && query.error.status === 409;
  const generating = query.isPending || query.data?.state === "generating";

  return (
    <section aria-labelledby={`${labelId}-h`} className="flex flex-col gap-4">
      <h2 id={`${labelId}-h`} className="text-xl font-semibold">
        {t("explanationHeading")}
      </h2>
      <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
        <span id={labelId} className="text-sm font-medium">
          {t("explanationLang")}
        </span>
        <div className="flex flex-wrap gap-2">
          {EXPLAIN_LANGS.map((l) => (
            <Button
              key={l}
              data-testid={`explanation-lang-${l}`}
              variant={l === lang ? "default" : "outline"}
              size="sm"
              aria-pressed={l === lang}
              onClick={() => onLangChange(l)}
            >
              {tLang(l)}
            </Button>
          ))}
        </div>
      </div>

      {query.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {t("explanationError")} {translateError(tErr, query.error)}
            {!isFinal && (
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                {tCommon("retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {/* Only a short status is announced; the explanation text itself is not a live region. */}
          <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {query.data?.state === "ready"
              ? t("loaded", { language: tLang(lang) })
              : generating
                ? t("generating")
                : ""}
          </p>
          <div aria-busy={generating}>
            {generating || query.data?.state !== "ready" ? (
              <p className="text-muted-foreground">{t("generating")}</p>
            ) : (
              <div
                data-testid="explanation-body"
                lang={explainLangTag(lang)}
                className="flex flex-col gap-4"
              >
                <div>
                  <h3 className="font-semibold">{t("summary")}</h3>
                  <p>{query.data.explanation.summary}</p>
                </div>
                {query.data.explanation.whatYouNeedToDo.length > 0 && (
                  <div>
                    <h3 className="font-semibold">{t("whatToDo")}</h3>
                    <ul className="list-disc pl-6">
                      {query.data.explanation.whatYouNeedToDo.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {query.data.explanation.consequencesIfIgnored && (
                  <div>
                    <h3 className="font-semibold">{t("consequences")}</h3>
                    <p>{query.data.explanation.consequencesIfIgnored}</p>
                  </div>
                )}
                {query.data.explanation.glossary.length > 0 && (
                  <div>
                    <h3 className="font-semibold">{t("glossary")}</h3>
                    <dl className={cn("grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]")}>
                      {query.data.explanation.glossary.map((g) => (
                        <div key={g.termDe} className="contents">
                          <dt lang="de" className="font-medium">
                            {g.termDe}
                          </dt>
                          <dd className="mb-2 sm:mb-0">{g.explanation}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
