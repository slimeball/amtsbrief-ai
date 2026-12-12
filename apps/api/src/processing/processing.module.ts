import { Module } from "@nestjs/common";
import { LettersModule } from "../letters/letters.module.js";
import { AnalyzeProcessor, MaintenanceProcessor, OcrProcessor } from "./processors.js";

/** BullMQ workers. Kept out of the HTTP test module so tests need no Redis. */
@Module({
  imports: [LettersModule],
  providers: [OcrProcessor, AnalyzeProcessor, MaintenanceProcessor],
})
export class ProcessingModule {}
