import { UPLOAD_LIMITS } from "@amtsbrief/shared";

export type FileValidationResult =
  { ok: true } | { ok: false; reason: "EMPTY" | "TOO_LARGE" | "UNSUPPORTED_TYPE" };

const EXTENSIONS: Record<string, (typeof UPLOAD_LIMITS.mimeTypes)[number]> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
};

/** Value for the <input accept> attribute. */
export const ACCEPT_ATTRIBUTE = [
  ...UPLOAD_LIMITS.mimeTypes,
  ...Object.keys(EXTENSIONS).map((ext) => `.${ext}`),
].join(",");

export const MAX_UPLOAD_MB = UPLOAD_LIMITS.maxBytes / (1024 * 1024);

/**
 * Client-side pre-check (AC2.1) for fast feedback. The API re-checks by magic
 * bytes (AC2.2) and the page limit, so this is a UX aid, not a security control.
 */
export function validateUploadFile(
  file: Pick<File, "name" | "size" | "type">,
): FileValidationResult {
  if (file.size === 0) return { ok: false, reason: "EMPTY" };
  if (file.size > UPLOAD_LIMITS.maxBytes) return { ok: false, reason: "TOO_LARGE" };
  const allowed: readonly string[] = UPLOAD_LIMITS.mimeTypes;
  if (allowed.includes(file.type)) return { ok: true };
  // Several browsers report HEIC files with an empty or "image/heif" MIME type.
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExt = EXTENSIONS[ext];
  if (byExt === "image/heic" && (file.type === "" || file.type === "image/heif"))
    return { ok: true };
  if (byExt && file.type === "") return { ok: true };
  return { ok: false, reason: "UNSUPPORTED_TYPE" };
}

export function formatBytes(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1)
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb)} MB`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1024))} KB`;
}
