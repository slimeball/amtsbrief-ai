import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorker, OEM, type Worker } from "tesseract.js";
import { OcrProvider, type OcrInput, type OcrResult } from "./ocr-provider.js";

/** Tesseract (WASM via tesseract.js) with the German `deu` model, AC3.1. Runs fully on our servers. */
export class TesseractOcrProvider extends OcrProvider {
  readonly name = "tesseract";
  readonly needsImages = true;
  private worker?: Promise<Worker>;

  constructor(private readonly langPath?: string) {
    super();
  }

  async recognize(input: OcrInput): Promise<OcrResult> {
    const worker = await (this.worker ??= createWorker("deu", OEM.LSTM_ONLY, {
      ...(this.langPath ? { langPath: this.langPath } : {}),
      // tesseract.js caches deu.traineddata in the working directory by default; keep it out of the repo / read-only app dir.
      cachePath: join(tmpdir(), "amtsbrief-tessdata"),
    }));
    const texts: string[] = [];
    const confidences: number[] = [];
    for (const page of input.pages) {
      const { data } = await worker.recognize(page);
      texts.push(data.text.trim());
      confidences.push(data.confidence);
    }
    const confidence = confidences.length
      ? confidences.reduce((a, b) => a + b, 0) / confidences.length
      : 0;
    return { text: texts.join("\n\n"), confidence: Math.round(confidence * 10) / 10 };
  }

  async dispose(): Promise<void> {
    if (this.worker) await (await this.worker).terminate();
  }
}
