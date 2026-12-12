"use client";

import type { LetterAnalysis } from "@amtsbrief/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useFormatters } from "./format";

type Deadline = LetterAnalysis["deadlines"][number];
type Amount = LetterAnalysis["amounts"][number];

/**
 * Verbatim quote from the OCR text (AC4.3). Revealed when its item is hovered or
 * focused; it is also wired as the item's accessible description so screen readers announce it.
 */
function SourceQuote({ id, quote }: { id: string; quote: string }) {
  const t = useTranslations("Detail");
  return (
    <figure
      id={id}
      className="mt-2 hidden border-l-4 border-primary bg-muted px-3 py-2 text-sm group-hover:block group-focus-within:block group-focus:block"
    >
      <figcaption className="text-xs font-semibold text-muted-foreground">
        {t("sourceLabel")}
      </figcaption>
      <blockquote data-testid="source-quote" lang="de" className="italic">
        „{quote}“
      </blockquote>
    </figure>
  );
}

const itemClass =
  "group rounded-md border p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function DeadlineItem({ deadline }: { deadline: Deadline }) {
  const t = useTranslations("Detail");
  const fmt = useFormatters();
  const quoteId = useId();
  return (
    // Focusable so keyboard and touch users can reveal the source quote (AC4.3, WCAG 2.1.1).
    // eslint-disable-next-line -- focusable so the source quote can be revealed by keyboard
    <li data-testid="deadline-item" tabIndex={0} aria-describedby={quoteId} className={itemClass}>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <time dateTime={deadline.date} className="font-semibold">
          {fmt.date(deadline.date)}
        </time>
        <span className="text-sm text-muted-foreground">({fmt.relativeDays(deadline.date)})</span>
        <span className="rounded border px-1.5 text-xs">
          {deadline.isLegalDeadline ? t("legalDeadline") : t("softDeadline")}
        </span>
      </p>
      <p lang="en">{deadline.description}</p>
      <SourceQuote id={quoteId} quote={deadline.sourceQuote} />
    </li>
  );
}

export function AmountItem({ amount }: { amount: Amount }) {
  const t = useTranslations();
  const fmt = useFormatters();
  const quoteId = useId();
  return (
    // eslint-disable-next-line -- focusable so the source quote can be revealed by keyboard
    <li data-testid="amount-item" tabIndex={0} aria-describedby={quoteId} className={itemClass}>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-lg font-semibold">
          {fmt.money(amount.amountCents, amount.currency)}
        </span>
        <span className="text-sm text-muted-foreground">{t(`Direction.${amount.direction}`)}</span>
      </p>
      <p lang="en">{amount.description}</p>
      <SourceQuote id={quoteId} quote={amount.sourceQuote} />
    </li>
  );
}
