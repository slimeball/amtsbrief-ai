import { Global, Module, type OnModuleDestroy, Inject } from "@nestjs/common";
import type { Env } from "../config/env.js";
import { APP_ENV } from "../config/tokens.js";
import { FixtureStore, resolveFixturesDir } from "./fixtures.js";
import { LlmProvider } from "./llm-provider.js";
import { MockLlmProvider } from "./mock-llm.provider.js";
import { MockOcrProvider } from "./mock-ocr.provider.js";
import { OcrProvider } from "./ocr-provider.js";
import { OpenAiCompatibleLlmProvider } from "./openai-compatible.provider.js";
import { TesseractOcrProvider } from "./tesseract-ocr.provider.js";

/** Chooses OCR/LLM implementations from OCR_PROVIDER / LLM_PROVIDER. Mock is the default everywhere. */
@Global()
@Module({
  providers: [
    {
      provide: FixtureStore,
      inject: [APP_ENV],
      useFactory: (env: Env) => new FixtureStore(resolveFixturesDir(env.MOCK_FIXTURES_DIR)),
    },
    {
      provide: OcrProvider,
      inject: [APP_ENV, FixtureStore],
      useFactory: (env: Env, fixtures: FixtureStore): OcrProvider =>
        env.OCR_PROVIDER === "tesseract"
          ? new TesseractOcrProvider(env.TESSERACT_LANG_PATH)
          : new MockOcrProvider(fixtures),
    },
    {
      provide: LlmProvider,
      inject: [APP_ENV, FixtureStore],
      useFactory: (env: Env, fixtures: FixtureStore): LlmProvider =>
        env.LLM_PROVIDER === "mock"
          ? new MockLlmProvider(fixtures)
          : new OpenAiCompatibleLlmProvider(env),
    },
  ],
  exports: [FixtureStore, OcrProvider, LlmProvider],
})
export class AiModule implements OnModuleDestroy {
  constructor(@Inject(OcrProvider) private readonly ocr: OcrProvider) {}

  async onModuleDestroy(): Promise<void> {
    if (this.ocr instanceof TesseractOcrProvider) await this.ocr.dispose();
  }
}
