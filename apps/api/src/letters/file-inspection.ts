import { HttpStatus } from "@nestjs/common";
import { UPLOAD_LIMITS } from "@amtsbrief/shared";
import { fileTypeFromBuffer } from "file-type";
import { PDFDocument } from "pdf-lib";
import { AppError } from "../common/app-error.js";

export type AcceptedMime = (typeof UPLOAD_LIMITS.mimeTypes)[number];

export interface InspectedFile {
  mimeType: AcceptedMime;
  ext: "pdf" | "jpg" | "png" | "heic";
  /** Known for PDFs at upload time; images are single-page. */
  pageCount: number;
}

const EXT: Record<AcceptedMime, InspectedFile["ext"]> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
};

/**
 * Determines the real file type from magic bytes (AC2.2) — the client's file name and
 * Content-Type are ignored — and enforces the size and page limits (AC2.1).
 */
export async function inspectUpload(buffer: Buffer): Promise<InspectedFile> {
  if (buffer.length > UPLOAD_LIMITS.maxBytes) {
    throw new AppError(
      "FILE_TOO_LARGE",
      HttpStatus.PAYLOAD_TOO_LARGE,
      "File exceeds the 10 MB limit.",
      {
        maxBytes: UPLOAD_LIMITS.maxBytes,
      },
    );
  }
  const detected = await fileTypeFromBuffer(buffer);
  const mime = detected?.mime === "image/heif" ? undefined : detected?.mime;
  if (!mime || !(UPLOAD_LIMITS.mimeTypes as readonly string[]).includes(mime)) {
    throw new AppError(
      "UNSUPPORTED_TYPE",
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      "Only PDF, JPG, PNG and HEIC files are supported.",
      {
        allowed: [...UPLOAD_LIMITS.mimeTypes],
      },
    );
  }
  const mimeType = mime as AcceptedMime;
  const pageCount = mimeType === "application/pdf" ? await countPdfPages(buffer) : 1;
  if (pageCount > UPLOAD_LIMITS.maxPages) {
    throw new AppError(
      "TOO_MANY_PAGES",
      HttpStatus.UNPROCESSABLE_ENTITY,
      `Letters can have at most ${UPLOAD_LIMITS.maxPages} pages.`,
      {
        maxPages: UPLOAD_LIMITS.maxPages,
        pageCount,
      },
    );
  }
  return { mimeType, ext: EXT[mimeType], pageCount };
}

async function countPdfPages(buffer: Buffer): Promise<number> {
  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    throw new AppError(
      "UNSUPPORTED_TYPE",
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      "The PDF file is damaged or cannot be read.",
    );
  }
}

/** Keeps only the base name, strips control/path characters and caps the length. */
export function sanitiseFileName(raw: string): string {
  // Multer decodes multipart file names as latin1; browsers send UTF-8.
  const utf8 = Buffer.from(raw, "latin1").toString("utf8");
  const base = utf8.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim();
  return (cleaned || "letter").slice(0, 200);
}
