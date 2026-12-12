import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Injectable } from "@nestjs/common";
import heicConvert from "heic-convert";

const exec = promisify(execFile);

/**
 * Turns an upload into page images for OCR. PDFs are rendered at 300 dpi with poppler's pdftoppm
 * (AC3.1). Temporary files live in a private temp dir that is always removed (spec §7).
 */
@Injectable()
export class Rasterizer {
  async toPages(file: Buffer, mimeType: string): Promise<Buffer[]> {
    switch (mimeType) {
      case "image/jpeg":
      case "image/png":
        return [file];
      case "image/heic":
      case "image/heif":
        return [Buffer.from(await heicConvert({ buffer: file, format: "JPEG", quality: 0.95 }))];
      case "application/pdf":
        return this.pdfToPngs(file);
      default:
        throw new Error(`Unsupported MIME type for OCR: ${mimeType}`);
    }
  }

  private async pdfToPngs(pdf: Buffer): Promise<Buffer[]> {
    const dir = await mkdtemp(join(tmpdir(), "amtsbrief-ocr-"));
    try {
      const input = join(dir, "in.pdf");
      await writeFile(input, pdf, { mode: 0o600 });
      await exec("pdftoppm", ["-r", "300", "-png", "-l", "5", input, join(dir, "page")], {
        timeout: 60_000,
      });
      const pages = (await readdir(dir))
        .filter((f) => f.startsWith("page") && f.endsWith(".png"))
        .sort();
      return await Promise.all(pages.map((p) => readFile(join(dir, p))));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
