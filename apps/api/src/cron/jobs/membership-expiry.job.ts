import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CronLockService } from '../shared/cron-lock.service';
import { BATCH_SIZE, CRON_LOCK_TTL, CRON_SCHEDULE } from '../../config/cron.config';
import { MemberStatus } from '../../common/enums';

const LOCK_KEY = 'lock:cron:membership-expiry';

/**
 * ACTIVE → EXPIRED once the expiry date has passed in the gym's own timezone (`gyms.timezone`), not the server's
 * or the database's: a membership is valid through its expiry date and lapses at the gym's next midnight. The job
 * runs every hour, so each gym's memberships flip within an hour of its local midnight. Until then the access
 * checks already treat them as expired (`effectiveMemberStatus`).
 */
@Injectable()
export class MembershipExpiryJob {
  private readonly logger = new Logger(MembershipExpiryJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lock: CronLockService,
  ) {}

  @Cron(CRON_SCHEDULE.MEMBERSHIP_EXPIRY)
  async run(): Promise<void> {
    await this.lock.withLock(LOCK_KEY, CRON_LOCK_TTL.MEMBERSHIP_EXPIRY, async () => {
      this.logger.log('started');
      const start = Date.now();
      try {
        const totalProcessed = await this.expire(new Date());
        this.logger.log(`processed ${totalProcessed} records in ${Date.now() - start}ms`);
      } catch (err) {
        this.logger.error('failed', err instanceof Error ? err.message : String(err));
      }
      this.logger.log('completed');
    });
  }

  /** Expires, in batches, every ACTIVE membership whose expiry date is before `now`'s date in its gym. */
  async expire(now: Date): Promise<number> {
    let totalProcessed = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      // The outer WHERE repeats the condition, so a row a renewal changed since the subquery read it is skipped.
      // A gym whose timezone Postgres can't read is skipped rather than failing the statement for every gym: CASE
      // only converts a known zone (a plain AND filter doesn't stop Postgres evaluating AT TIME ZONE first), and the
      // NULL it gives otherwise matches no row.
      const count = await this.prisma.$executeRaw`
        UPDATE gym_members gm
        SET status = ${MemberStatus.EXPIRED}, updated_at = now()
        FROM gyms g
        WHERE g.id = gm.gym_id
          AND gm.status = ${MemberStatus.ACTIVE}
          AND gm.expiry_date < CASE WHEN g.timezone IN (SELECT name FROM pg_timezone_names)
                                    THEN (${now}::timestamptz AT TIME ZONE g.timezone)::date END
          AND gm.id IN (
            SELECT m.id
            FROM gym_members m
            JOIN gyms mg ON mg.id = m.gym_id
            WHERE m.status = ${MemberStatus.ACTIVE}
              AND m.expiry_date < CASE WHEN mg.timezone IN (SELECT name FROM pg_timezone_names)
                                       THEN (${now}::timestamptz AT TIME ZONE mg.timezone)::date END
            LIMIT ${BATCH_SIZE}
          )
      `;
      totalProcessed += count;
      if (count < BATCH_SIZE) break;
    }
    return totalProcessed;
  }
}
