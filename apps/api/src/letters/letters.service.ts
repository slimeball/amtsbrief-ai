import type { FailureReason } from "@amtsbrief/shared";
import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import type { ExplainLang, LetterDetailDto, LetterSummaryDto, UiLocale } from "@amtsbrief/shared";
import type { LetterStatus } from "@prisma/client";
import { AppError } from "../common/app-error.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { PipelineQueues } from "../queues/queues.js";
import { ObjectStorage, letterKey, letterPrefix } from "../storage/object-storage.js";
import { inspectUpload, sanitiseFileName } from "./file-inspection.js";
import { toDetail, toSummary } from "./letter.mapper.js";
import { LIST_ORDER, afterCursor, decodeCursor, encodeCursor } from "./list-cursor.js";

export const FILE_URL_TTL_SECONDS = 5 * 60;
/** Uploads fail fast instead of hanging while Redis/the queue is unreachable. */
export const QUEUE_TIMEOUT_MS = 2_000;

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let t: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error("queue timeout")), ms);
    t.unref();
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(t));
};

/**
 * 503 SERVICE_UNAVAILABLE (docs/api.md) when the processing queue cannot be reached.
 */
const queueUnavailable = () =>
  new AppError(
    "SERVICE_UNAVAILABLE",
    HttpStatus.SERVICE_UNAVAILABLE,
    "Processing is temporarily unavailable. Please try again in a moment.",
  );

const notFound = () => new AppError("LETTER_NOT_FOUND", HttpStatus.NOT_FOUND, "Letter not found.");

/** AC5.1: the default explanation language follows the UI language (German UI → simple German). */
export const defaultExplainLang = (ui: UiLocale): ExplainLang => (ui === "de" ? "de_simple" : ui);

@Injectable()
export class LettersService {
  private readonly logger = new Logger(LettersService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ObjectStorage) private readonly storage: ObjectStorage,
    @Inject(PipelineQueues) private readonly queues: PipelineQueues,
  ) {}

  async upload(
    userId: string,
    file: { buffer: Buffer; originalname: string; size: number },
    explainLang?: ExplainLang,
  ): Promise<LetterSummaryDto> {
    const inspected = await inspectUpload(file.buffer);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError("UNAUTHENTICATED", HttpStatus.UNAUTHORIZED, "Please sign in.");

    // Check the queue before storing anything, so a Redis outage leaves no row or object behind.
    try {
      await withTimeout(this.queues.ping(), QUEUE_TIMEOUT_MS);
    } catch {
      this.logger.warn("upload rejected: queue unavailable");
      throw queueUnavailable();
    }

    const id = randomUUID();
    const storageKey = letterKey(userId, id, inspected.ext);
    await this.storage.put(storageKey, file.buffer, inspected.mimeType);
    try {
      const letter = await this.prisma.letter.create({
        data: {
          id,
          userId,
          storageKey,
          mimeType: inspected.mimeType,
          sizeBytes: file.buffer.length,
          pageCount: inspected.pageCount,
          originalName: sanitiseFileName(file.originalname),
        },
      });
      try {
        await withTimeout(
          this.queues.enqueueOcr({
            letterId: id,
            explainLang: explainLang ?? defaultExplainLang(user.uiLocale),
          }),
          QUEUE_TIMEOUT_MS,
        );
      } catch (err) {
        // Redis went away between the check and the enqueue. Undo everything (the catch below deletes
        // row + object) and also drop a job that may still be delivered later from the offline queue.
        await this.queues.removeLetterJobs(id);
        this.logger.warn(
          `upload rejected: enqueue failed (${err instanceof Error ? err.name : "error"})`,
        );
        throw queueUnavailable();
      }
      this.logger.log(
        `letter ${id} uploaded (${inspected.mimeType}, ${inspected.pageCount} page(s))`,
      );
      return toSummary(letter);
    } catch (e) {
      // Never leave an orphaned personal document behind.
      await this.prisma.letter.deleteMany({ where: { id } });
      await this.storage.deletePrefix(letterPrefix(userId, id));
      throw e;
    }
  }

  async list(
    userId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: LetterSummaryDto[]; nextCursor: string | null }> {
    const rows = await this.prisma.letter.findMany({
      where: { userId, ...(cursor ? afterCursor(decodeCursor(cursor)) : {}) },
      orderBy: LIST_ORDER,
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    const nextCursor =
      rows.length > limit && last
        ? encodeCursor({
            d: last.nextDeadline?.toISOString().slice(0, 10) ?? null,
            c: last.createdAt.toISOString(),
            i: last.id,
          })
        : null;
    return { items: page.map(toSummary), nextCursor };
  }

  async detail(userId: string, id: string): Promise<LetterDetailDto> {
    const letter = await this.prisma.letter.findFirst({
      where: { id, userId },
      include: { analysis: true },
    });
    if (!letter) throw notFound();
    return toDetail(letter);
  }

  async fileUrl(userId: string, id: string): Promise<string> {
    const letter = await this.prisma.letter.findFirst({ where: { id, userId } });
    if (!letter) throw notFound();
    return this.storage.presignGet(letter.storageKey, FILE_URL_TTL_SECONDS);
  }

  /** F9 / AC9.1: storage first (idempotent), then the row; analysis + explanations cascade. */
  async delete(userId: string, id: string): Promise<void> {
    const letter = await this.prisma.letter.findFirst({ where: { id, userId } });
    if (!letter) throw notFound();
    await this.hardDelete(letter);
  }

  /** Removes all stored objects and the DB row (cascade). Shared by F9 and the retention job. */
  async hardDelete(letter: { id: string; userId: string }): Promise<void> {
    await this.queues.removeLetterJobs(letter.id);
    await this.storage.deletePrefix(letterPrefix(letter.userId, letter.id));
    await this.prisma.letter.deleteMany({ where: { id: letter.id } });
    this.logger.log(`letter ${letter.id} deleted`);
  }

  /** Status transition that is a no-op if the letter was deleted meanwhile. Returns false then. */
  async setStatus(
    id: string,
    status: LetterStatus,
    failureReason: FailureReason | null = null,
  ): Promise<boolean> {
    const res = await this.prisma.letter.updateMany({
      where: { id },
      data: { status, failureReason },
    });
    return res.count > 0;
  }
}
