"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { translateError } from "@/lib/api/errors";
import { useDeleteLetter } from "@/lib/api/queries";
import { Button } from "./ui/button";

/** F9: hard delete behind a modal confirmation (native <dialog> gives focus trap + Escape). */
export function DeleteLetter({ letterId }: { letterId: string }) {
  const t = useTranslations("Detail");
  const tCommon = useTranslations("Common");
  const tErr = useTranslations("Errors");
  const router = useRouter();
  const del = useDeleteLetter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal?.();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <Button ref={triggerRef} variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" />
        {t("delete")}
      </Button>
      <dialog
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc`}
        onClose={() => open && close()}
        className="m-auto max-w-md rounded-lg border bg-background p-6 text-foreground shadow-lg backdrop:bg-black/50"
      >
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {t("delete")}
        </h2>
        <p id={`${id}-desc`} className="mt-2 text-sm">
          {t("deleteQuestion")}
        </p>
        {del.isError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {translateError(tErr, del.error)}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={close}>
            {tCommon("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={del.isPending}
            onClick={() =>
              del.mutate(letterId, {
                onSuccess: () => {
                  setOpen(false);
                  router.replace("/letters");
                },
              })
            }
          >
            {del.isPending ? t("deleting") : t("confirmDelete")}
          </Button>
        </div>
      </dialog>
    </>
  );
}
