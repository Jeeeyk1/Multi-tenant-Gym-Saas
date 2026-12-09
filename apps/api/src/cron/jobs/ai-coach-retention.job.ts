import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CronLockService } from '../shared/cron-lock.service';
import { BATCH_SIZE, CRON_LOCK_TTL, CRON_SCHEDULE } from '../../config/cron.config';
import { COACH_LIMITS } from '../../modules/ai/domain/coach-chat';

const LOCK_KEY = 'lock:cron:ai-coach-retention';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes members' AI coach chats whose last message is older than the retention period (90 days).
 * Messages go with each chat (ON DELETE CASCADE). Idempotent: a second run finds nothing to delete.
 */
@Injectable()
export class AiCoachRetentionJob {
  private readonly logger = new Logger(AiCoachRetentionJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lock: CronLockService,
  ) {}

  @Cron(CRON_SCHEDULE.AI_COACH_RETENTION)
  async run(): Promise<void> {
    await this.lock.withLock(LOCK_KEY, CRON_LOCK_TTL.AI_COACH_RETENTION, async () => {
      this.logger.log('started');
      const start = Date.now();
      const cutoff = new Date(Date.now() - COACH_LIMITS.retentionDays * DAY_MS);
      let deleted = 0;

      try {
        // Deleted rows leave the result set, so each batch reads from the start again.
        // eslint-disable-next-line no-constant-condition
        while (true) {
          const batch = await this.prisma.aiCoachConversation.findMany({
            where: { lastMessageAt: { lt: cutoff } },
            select: { id: true },
            orderBy: { lastMessageAt: 'asc' },
            take: BATCH_SIZE,
          });
          if (batch.length === 0) break;

          // The cutoff is checked again: a chat that got a new message meanwhile stays.
          const { count } = await this.prisma.aiCoachConversation.deleteMany({
            where: { id: { in: batch.map((c) => c.id) }, lastMessageAt: { lt: cutoff } },
          });
          deleted += count;
          if (batch.length < BATCH_SIZE) break;
        }
        this.logger.log(`deleted ${deleted} chats older than ${cutoff.toISOString()} in ${Date.now() - start}ms`);
      } catch (err) {
        this.logger.error(`failed after deleting ${deleted} chats`, err instanceof Error ? err.stack : String(err));
      }

      this.logger.log('completed');
    });
  }
}
