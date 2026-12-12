"use client";

import { UPLOAD_LIMITS, type ExplainLang, type UiLocale } from "@amtsbrief/shared";
import { Camera, FileUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { useRouter } from "@/i18n/navigation";
import { isRetryableError, translateError } from "@/lib/api/errors";
import { useUploadLetter } from "@/lib/api/queries";
import { EXPLAIN_LANGS, defaultExplainLang } from "@/lib/explain-lang";
import {
  ACCEPT_ATTRIBUTE,
  MAX_UPLOAD_MB,
  formatBytes,
  validateUploadFile,
} from "@/lib/upload-validation";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";

/** Shows a separate camera button only on touch devices; desktop keeps a single file input. */
function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    setCoarse(
      typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches,
    );
  }, []);
  return coarse;
}

export function UploadForm() {
  const t = useTranslations("Upload");
  const tLang = useTranslations("ExplainLang");
  const tErr = useTranslations("Errors");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const router = useRouter();
  const upload = useUploadLetter();
  const id = useId();
  const coarsePointer = useCoarsePointer();
  const cameraRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [explainLang, setExplainLang] = useState<ExplainLang>(
    defaultExplainLang(locale as UiLocale),
  );

  const errorMessage = clientError ?? (upload.isError ? translateError(tErr, upload.error) : null);
  // Server/network failures (e.g. 503 SERVICE_UNAVAILABLE) can succeed on a retry with the same file.
  const canRetry = clientError === null && upload.isError && isRetryableError(upload.error);
  const onUploaded = {
    onSuccess: (letter: { id: string }) => router.push(`/letters/${letter.id}`),
  };
  useEffect(() => {
    if (errorMessage) errorRef.current?.focus();
  }, [errorMessage]);

  function selectFile(candidate: File | undefined) {
    upload.reset();
    if (!candidate) return;
    const result = validateUploadFile(candidate);
    if (!result.ok) {
      setFile(null);
      setClientError(
        result.reason === "TOO_LARGE"
          ? t("tooLarge", { maxMb: MAX_UPLOAD_MB })
          : result.reason === "EMPTY"
            ? t("empty")
            : t("unsupported"),
      );
      return;
    }
    setClientError(null);
    setFile(candidate);
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.target.files?.[0]);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    upload.mutate({ file, explainLang }, onUploaded);
  }

  const inputId = `${id}-file`;
  const statusId = `${id}-selected`;
  const errorId = `${id}-error`;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" aria-describedby={`${id}-limits`}>
      <p id={`${id}-limits`} className="text-muted-foreground">
        {t("lead", { maxMb: MAX_UPLOAD_MB, maxPages: UPLOAD_LIMITS.maxPages })}
      </p>

      {errorMessage && (
        <div ref={errorRef} tabIndex={-1}>
          <Alert variant="destructive" role="alert" id={errorId}>
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>{errorMessage}</span>
              {canRetry && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!file || upload.isPending}
                  onClick={() => file && upload.mutate({ file, explainLang }, onUploaded)}
                >
                  {tCommon("retry")}
                </Button>
              )}
            </AlertDescription>
          </Alert>
        </div>
      )}

      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-input p-10 text-center transition-colors hover:bg-accent",
          "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
          dragging && "border-primary bg-accent",
        )}
      >
        <FileUp aria-hidden="true" className="size-10 text-primary" />
        <span className="text-base font-medium">
          {dragging ? t("dropzoneActive") : t("dropzoneLabel")}
        </span>
        <span className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium">
          {t("chooseFile")}
        </span>
        <input
          id={inputId}
          name="file"
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          onChange={onInputChange}
          className="sr-only"
          aria-describedby={[statusId, errorMessage ? errorId : null].filter(Boolean).join(" ")}
          aria-invalid={clientError ? true : undefined}
        />
      </label>

      {coarsePointer && (
        <div>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onInputChange}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          <Button variant="outline" onClick={() => cameraRef.current?.click()}>
            <Camera aria-hidden="true" />
            {t("takePhoto")}
          </Button>
        </div>
      )}

      <p id={statusId} aria-live="polite" className="text-sm">
        {file ? t("selected", { name: file.name, size: formatBytes(file.size, locale) }) : null}
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-lang`} className="text-sm font-medium">
          {t("explainLang")}
        </label>
        <select
          id={`${id}-lang`}
          value={explainLang}
          onChange={(e) => setExplainLang(e.target.value as ExplainLang)}
          className="h-10 max-w-xs rounded-md border border-input bg-background px-3 text-sm"
        >
          {EXPLAIN_LANGS.map((lang) => (
            <option key={lang} value={lang}>
              {tLang(lang)}
            </option>
          ))}
        </select>
      </div>

      <p className="text-sm text-muted-foreground">{t("privacyNote")}</p>

      <div>
        <Button type="submit" size="lg" disabled={!file || upload.isPending}>
          {upload.isPending ? t("submitting") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
