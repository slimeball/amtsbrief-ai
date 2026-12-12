export interface OcrInput {
  /** Raster images (PNG/JPEG), one per page. Empty for providers that don't need images. */
  pages: Buffer[];
  /** Sanitised upload name; only the mock provider uses it (fixture lookup). */
  originalName: string;
}

export interface OcrResult {
  text: string;
  /** Mean word confidence, 0–100. */
  confidence: number;
}

export abstract class OcrProvider {
  abstract readonly name: string;
  /** False for the mock, so CI doesn't need poppler or HEIC decoding. */
  abstract readonly needsImages: boolean;
  abstract recognize(input: OcrInput): Promise<OcrResult>;
}
