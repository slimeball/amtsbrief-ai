"use client";

import type { LetterSummaryDto } from "@amtsbrief/shared";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { translateError } from "@/lib/api/errors";
import { useLetters } from "@/lib/api/queries";
import { useFormatters } from "./format";
import { StatusBadge } from "./status-badge";
import { Alert, AlertDescription } from "./ui/alert";
import { Button, buttonVariants } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { UrgencyBadge } from "./urgency-badge";

function UploadLink() {
  const t = useTranslations("Letters");
  return (
    <Link href="/letters/new" className={buttonVariants()}>
      <Upload aria-hidden="true" />
      {t("uploadCta")}
    </Link>
  );
}

function LetterRow({ letter }: { letter: LetterSummaryDto }) {
  const t = useTranslations();
  const fmt = useFormatters();
  return (
    <li
      data-testid="letter-row"
      className="relative rounded-lg border p-4 hover:bg-accent/50 has-[a:focus-visible]:bg-accent/50 has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">
            {/* Stretched link: whole card is clickable, one tab stop per row. */}
            <Link
              href={`/letters/${letter.id}`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {letter.senderName ?? letter.originalName}
            </Link>
          </h2>
          <p className="text-sm text-muted-foreground">
            {letter.category ? `${t(`Category.${letter.category}`)} · ` : ""}
            {t("Letters.received", { date: fmt.dateTime(letter.createdAt) })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {letter.urgency && <UrgencyBadge urgency={letter.urgency} />}
          <StatusBadge status={letter.status} />
        </div>
      </div>
      <p className="mt-2 text-sm">
        <span className="font-medium">{t("Letters.deadline")}: </span>
        {letter.nextDeadline ? (
          <>
            <time dateTime={letter.nextDeadline}>{fmt.date(letter.nextDeadline)}</time> (
            {fmt.relativeDays(letter.nextDeadline)})
          </>
        ) : (
          t("Letters.noDeadline")
        )}
      </p>
    </li>
  );
}

export function LetterList() {
  const t = useTranslations();
  const tErr = useTranslations("Errors");
  const query = useLetters();
  const letters = query.data?.pages.flatMap((p) => p.items) ?? [];

  if (query.isPending) {
    return (
      <div aria-busy="true">
        <p role="status" className="sr-only">
          {t("Common.loading")}
        </p>
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>
            {t("Letters.loadError")} {translateError(tErr, query.error)}
          </span>
          <Button variant="outline" onClick={() => query.refetch()}>
            {t("Common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (letters.length === 0) {
    return (
      <section
        aria-labelledby="empty-title"
        className="rounded-lg border border-dashed p-10 text-center"
      >
        <h2 id="empty-title" className="text-lg font-semibold">
          {t("Letters.emptyTitle")}
        </h2>
        <p className="mb-6 mt-2 text-muted-foreground">{t("Letters.emptyBody")}</p>
        <UploadLink />
      </section>
    );
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <UploadLink />
      </div>
      <ul aria-label={t("Letters.listLabel")} className="flex flex-col gap-3">
        {letters.map((letter) => (
          <LetterRow key={letter.id} letter={letter} />
        ))}
      </ul>
      {query.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            {t("Letters.loadMore")}
          </Button>
        </div>
      )}
    </>
  );
}
