import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ExplainLang,
  type GeneratingResponse,
  type LetterDetailDto,
  type LetterSummaryDto,
  UPLOAD_LIMITS,
} from "@amtsbrief/shared";
import type { Response } from "express";
import { z } from "zod";
import { CurrentUserId, SessionGuard } from "../auth/session.guard.js";
import { AppError } from "../common/app-error.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { ExplanationService } from "../processing/explanation.service.js";
import { LettersService } from "./letters.service.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Malformed ids are indistinguishable from unknown ones (AC1.4: no enumeration hints). */
const LetterId = z.string().regex(UUID);
const ListQuery = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const UploadBody = z.object({ explainLang: ExplainLang.optional() });

class LetterIdPipe {
  transform(value: unknown): string {
    const r = LetterId.safeParse(value);
    if (!r.success)
      throw new AppError("LETTER_NOT_FOUND", HttpStatus.NOT_FOUND, "Letter not found.");
    return r.data;
  }
}

@Controller("letters")
@UseGuards(SessionGuard)
export class LettersController {
  constructor(
    @Inject(LettersService) private readonly letters: LettersService,
    @Inject(ExplanationService) private readonly explanations: ExplanationService,
  ) {}

  @Post()
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: UPLOAD_LIMITS.maxBytes, files: 1, fields: 5 } }),
  )
  upload(
    @CurrentUserId() userId: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string; size: number } | undefined,
    @Body(new ZodValidationPipe(UploadBody)) body: z.infer<typeof UploadBody>,
  ): Promise<LetterSummaryDto> {
    if (!file)
      throw new AppError(
        "FILE_REQUIRED",
        HttpStatus.BAD_REQUEST,
        'Attach the letter as multipart field "file".',
      );
    return this.letters.upload(userId, file, body.explainLang);
  }

  @Get()
  list(
    @CurrentUserId() userId: string,
    @Query(new ZodValidationPipe(ListQuery)) q: z.infer<typeof ListQuery>,
  ) {
    return this.letters.list(userId, q.cursor, q.limit);
  }

  @Get(":id")
  detail(
    @CurrentUserId() userId: string,
    @Param("id", LetterIdPipe) id: string,
  ): Promise<LetterDetailDto> {
    return this.letters.detail(userId, id);
  }

  @Get(":id/file")
  async file(
    @CurrentUserId() userId: string,
    @Param("id", LetterIdPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader("Cache-Control", "no-store");
    res.redirect(HttpStatus.FOUND, await this.letters.fileUrl(userId, id));
  }

  @Get(":id/explanations/:lang")
  async explanation(
    @CurrentUserId() userId: string,
    @Param("id", LetterIdPipe) id: string,
    @Param("lang", new ZodValidationPipe(ExplainLang)) lang: ExplainLang,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.explanations.getOrRequest(userId, id, lang);
    if (result.status === "READY") return result.data;
    res.status(HttpStatus.ACCEPTED);
    return result satisfies GeneratingResponse;
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@CurrentUserId() userId: string, @Param("id", LetterIdPipe) id: string): Promise<void> {
    return this.letters.delete(userId, id);
  }
}
