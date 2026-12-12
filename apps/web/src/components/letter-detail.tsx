"use client";

import type { ExplainLang, LetterDetailDto, UiLocale } from "@amtsbrief/shared";
import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { ApiRequestError, translateError } from "@/lib/api/errors";
import { useLetter } from "@/lib/api/queries";
import { defaultExplainLang } from "@/lib/explain-lang";
import { DeleteLetter } from "./delete-letter";
import { Disclaimer } from "./disclaimer";
import { ExplanationPanel } from "./explanation-panel";
import { AmountItem, DeadlineItem } from "./extracted-items";
import { useFormatters } from "./format";
import { StatusBadge } from "./status-badge";
import { StatusProgress } from "./status-progress";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { UrgencyBadge } from "./urgency-badge";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">{title}</h2>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function ReadyContent({
  letter,
}: {
  letter: LetterDetailDto & { analysis: NonNullable<LetterDetailDto["analysis"]> };
}) {
  const t = useTranslations();
  const fmt = useFormatters();
  const locale = useLocale();
  const [lang, setLang] = useState<ExplainLang>(defaultExplainLang(locale as UiLocale));
  const { analysis } = letter;
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div>
          <UrgencyBadge urgency={analysis.urgency} className="text-sm" />
        </div>
        <p className="text-sm">
          <span className="font-medium">{t("Detail.urgencyReason")}: </span>
          <span lang="en">{analysis.urgencyReason}</span>
        </p>
      </div>

      {analysis.warnings.map((w) => (
        <Alert key={w} variant="warning">
          <AlertDescription>{t(`Warnings.${w}`)}</AlertDescription>
        </Alert>
      ))}

      <ExplanationPanel letterId={letter.id} lang={lang} onLangChange={setLang} />

      <div className="grid gap-6 md:grid-cols-2">
        <Section title={t("Detail.deadlines")}>
          {analysis.deadlines.length ? (
            <ul className="flex flex-col gap-2">
              {analysis.deadlines.map((d) => (
                <DeadlineItem key={`${d.date}-${d.description}`} deadline={d} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{t("Detail.noDeadlines")}</p>
          )}
        </Section>
        <Section title={t("Detail.amounts")}>
          {analysis.amounts.length ? (
            <ul className="flex flex-col gap-2">
              {analysis.amounts.map((a) => (
                <AmountItem key={`${a.amountCents}-${a.description}`} amount={a} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{t("Detail.noAmounts")}</p>
          )}
        </Section>
      </div>

      {analysis.actionItems.length > 0 && (
        <Section title={t("Detail.actionItems")}>
          <ul className="flex flex-col gap-2">
            {analysis.actionItems.map((item, i) => (
              <li key={item.title} className="flex items-start gap-2">
                <input
                  id={`action-${i}`}
                  type="checkbox"
                  checked={checked[i] ?? false}
                  onChange={(e) => setChecked((c) => ({ ...c, [i]: e.target.checked }))}
                  className="mt-1 size-4 accent-primary"
                />
                <label htmlFor={`action-${i}`}>
                  <span lang="en">{item.title}</span>{" "}
                  <span className="text-sm text-muted-foreground">
                    ({item.required ? t("Detail.required") : t("Detail.optional")}
                    {item.dueDate ? `, ${t("Detail.due", { date: fmt.date(item.dueDate) })}` : ""})
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t("Detail.references")}>
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="font-medium">{t("Detail.subject")}</dt>
          <dd lang="de">{analysis.subjectDe}</dd>
          {analysis.letterDate && (
            <>
              <dt className="font-medium">{t("Detail.letterDate")}</dt>
              <dd>{fmt.date(analysis.letterDate)}</dd>
            </>
          )}
          {analysis.referenceNumbers.map((r) => (
            <div key={r.value} className="contents">
              <dt lang="de" className="font-medium">
                {r.label}
              </dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}

export function LetterDetail({ id }: { id: string }) {
  const t = useTranslations();
  const tErr = useTranslations("Errors");
  const fmt = useFormatters();
  const query = useLetter(id);

  const back = (
    <Link
      href="/letters"
      className="inline-flex items-center gap-1 text-sm font-medium text-primary underline"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {t("Detail.back")}
    </Link>
  );

  if (query.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-4">
        {back}
        <p role="status" className="sr-only">
          {t("Common.loading")}
        </p>
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (query.isError) {
    const notFound = query.error instanceof ApiRequestError && query.error.status === 404;
    return (
      <div className="flex flex-col gap-4">
        {back}
        <h1 className="text-2xl font-bold">{t("Detail.loadError")}</h1>
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {translateError(tErr, query.error)}
            {!notFound && (
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                {t("Common.retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const letter = query.data;
  const isImage = letter.mimeType.startsWith("image/") && letter.mimeType !== "image/heic";

  return (
    <article className="flex flex-col gap-6">
      {back}
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">{letter.senderName ?? letter.originalName}</h1>
        <p className="text-sm text-muted-foreground">
          {letter.category ? `${t(`Category.${letter.category}`)} · ` : ""}
          {t("Letters.received", { date: fmt.dateTime(letter.createdAt) })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{t("Detail.statusHeading")}:</span>
          <StatusBadge status={letter.status} />
        </div>
        <StatusProgress status={letter.status} />
      </header>

      {letter.status === "FAILED" && (
        <Alert variant="destructive">
          <AlertTitle>{t("Detail.failedTitle")}</AlertTitle>
          <AlertDescription>
            {t("Detail.failedBody")}
            {letter.failureReason && (
              <span className="mt-1 block text-xs">{letter.failureReason}</span>
            )}
          </AlertDescription>
        </Alert>
      )}

      <Disclaimer />

      {letter.status === "READY" && letter.analysis && (
        <ReadyContent letter={{ ...letter, analysis: letter.analysis }} />
      )}

      <Section title={t("Detail.original")}>
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- presigned, short-lived URL; next/image can't optimise it
          <img
            src={api.letterFileUrl(letter.id)}
            alt={t("Detail.originalAlt", { name: letter.originalName })}
            className="max-h-[70vh] w-auto rounded border"
          />
        ) : null}
        <p className="mt-2">
          <a
            href={api.letterFileUrl(letter.id)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-primary underline"
          >
            {t("Detail.openOriginal")} ({letter.originalName})
          </a>
        </p>
      </Section>

      {letter.ocrText && (
        <details className="rounded-lg border p-4">
          <summary className="cursor-pointer font-semibold">{t("Detail.ocrText")}</summary>
          {letter.ocrConfidence !== null && (
            <p className="mt-2 text-sm text-muted-foreground">
              {t("Detail.ocrConfidence", { value: Math.round(letter.ocrConfidence) })}
            </p>
          )}
          <pre lang="de" className="mt-2 whitespace-pre-wrap break-words font-sans text-sm">
            {letter.ocrText}
          </pre>
        </details>
      )}

      <div>
        <DeleteLetter letterId={letter.id} />
      </div>
    </article>
  );
}
