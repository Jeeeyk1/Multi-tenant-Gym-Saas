import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CronLockService } from '../shared/cron-lock.service';
import { BATCH_SIZE, CRON_LOCK_TTL, CRON_SCHEDULE } from '../../config/cron.config';
import { MemberStatus } from '../../common/enums';
import { addMonths, localDate } from '../../common/time/local-date';
import { isValidTimeZone } from '../../common/time/time-zone';
import { expiryCalendarDate } from '../../modules/members/domain/membership-expiry';

const LOCK_KEY = 'lock:cron:auto-suspend';

@Injectable()
export class AutoSuspendJob {
  private readonly logger = new Logger(AutoSuspendJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lock: CronLockService,
  ) {}

  @Cron(CRON_SCHEDULE.AUTO_SUSPEND)
  async run(): Promise<void> {
    await this.lock.withLock(LOCK_KEY, CRON_LOCK_TTL.AUTO_SUSPEND, async () => {
      this.logger.log('started');
      const start = Date.now();
      let totalProcessed = 0;

      try {
        const now = new Date();

        // Page by id cursor. Rows that don't qualify yet stay in the result set, so
        // without a cursor a full batch of them would be re-read forever.
        let cursor: string | undefined;

        // eslint-disable-next-line no-constant-condition
        while (true) {
          // Load EXPIRED members with their gym's threshold config
          const batch = await this.prisma.gymMember.findMany({
            where: { status: MemberStatus.EXPIRED, ...(cursor ? { id: { gt: cursor } } : {}) },
            select: {
              id: true,
              expiryDate: true,
              gym: { select: { autoSuspendMonths: true, timezone: true } },
            },
            orderBy: { id: 'asc' },
            take: BATCH_SIZE,
          });

          if (batch.length === 0) break;

          // Filter: only those past their gym's inactivity threshold, counted in calendar months from the gym's
          // today (gyms.timezone). A gym whose zone can't be read is skipped rather than failing the batch.
          const toSuspend = batch.filter((m) => {
            if (!isValidTimeZone(m.gym.timezone)) return false;
            const threshold = addMonths(localDate(now, m.gym.timezone), -m.gym.autoSuspendMonths);
            return expiryCalendarDate(m.expiryDate) <= threshold;
          });

          if (toSuspend.length > 0) {
            await this.prisma.gymMember.updateMany({
              where: { id: { in: toSuspend.map((m) => m.id) } },
              data: { status: MemberStatus.SUSPENDED, updatedAt: new Date() },
            });
            totalProcessed += toSuspend.length;
          }

          if (batch.length < BATCH_SIZE) break;
          cursor = batch[batch.length - 1].id;
        }

        this.logger.log(`processed ${totalProcessed} records in ${Date.now() - start}ms`);
      } catch (err) {
        this.logger.error('failed', err instanceof Error ? err.message : String(err));
      }

      this.logger.log('completed');
    });
  }
}
