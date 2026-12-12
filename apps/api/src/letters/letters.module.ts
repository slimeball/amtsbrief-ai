import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { Clock, SystemClock } from "../common/clock.js";
import { AnalysisService } from "../processing/analysis.service.js";
import { ExplanationService } from "../processing/explanation.service.js";
import { OcrPipelineService } from "../processing/ocr-pipeline.service.js";
import { Rasterizer } from "../processing/rasterizer.js";
import { RetentionService } from "../processing/retention.service.js";
import { LettersController } from "./letters.controller.js";
import { LettersService } from "./letters.service.js";

const services = [
  LettersService,
  ExplanationService,
  AnalysisService,
  OcrPipelineService,
  RetentionService,
  Rasterizer,
];

@Module({
  imports: [AuthModule],
  controllers: [LettersController],
  providers: [...services, { provide: Clock, useClass: SystemClock }],
  exports: services,
})
export class LettersModule {}
