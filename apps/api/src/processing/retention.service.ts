import { Inject, Injectable, Logger } from "@nestjs/common";
import { Clock } from "../common/clock.js";
import { LettersService } from "../letters/letters.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const FAILED_RETENTION_DAYS = 30;

/** Spec §7: letters stuck in FAILED are purged (DB + storage) after 30 days by a daily job. */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(LettersService) private readonly letters: LettersService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async purgeFailed(): Promise<number> {
    const cutoff = new Date(this.clock.now().getTime() - FAILED_RETENTION_DAYS * 86_400_000);
    const stale = await this.prisma.letter.findMany({
      where: { status: "FAILED", updatedAt: { lt: cutoff } },
      select: { id: true, userId: true },
      take: 500,
    });
    for (const letter of stale) await this.letters.hardDelete(letter);
    if (stale.length)
      this.logger.log(
        `purged ${stale.length} failed letter(s) older than ${FAILED_RETENTION_DAYS} days`,
      );
    return stale.length;
  }
}
