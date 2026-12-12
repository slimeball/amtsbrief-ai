import type { FixtureStore } from "./fixtures.js";
import { OcrProvider, type OcrInput, type OcrResult } from "./ocr-provider.js";

/**
 * Returns samples/<id>.txt for an upload named <id>.pdf/.jpg (samples/README.md), else the default
 * sample. Test hooks: a name containing "lowconf" yields confidence 40 (AC3.2); "fail" throws (AC3.3).
 */
export class MockOcrProvider extends OcrProvider {
  readonly name = "mock";
  readonly needsImages = false;
  constructor(private readonly fixtures: FixtureStore) {
    super();
  }

  recognize(input: OcrInput): Promise<OcrResult> {
    const name = input.originalName.toLowerCase();
    if (name.includes("fail")) return Promise.reject(new Error("Mock OCR failure"));
    const fixture = this.fixtures.forUpload(input.originalName);
    return Promise.resolve({ text: fixture.text, confidence: name.includes("lowconf") ? 40 : 95 });
  }
}
