import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../shared/cron-lock.service';
import { CRON_LOCK_TTL, CRON_SCHEDULE } from '../../config/cron.config';
import { MembersRepository } from '../../modules/members/infrastructure/persistence/members.repository';
import { EmailService } from '../../common/email/email.service';
import { RedisService } from '../../common/redis/redis.service';

const LOCK_KEY = 'lock:cron:send-member-invites';
const BATCH_SIZE = 25; // per tick — keeps under the email provider's rate limits
const MAX_ATTEMPTS = 5;
/** How long one instance holds an invite it is sending, so no other instance sends it too. */
const CLAIM_SECONDS = 10 * 60;

/**
 * Drains the member-invite outbox (populated by bulk import) in small batches so
 * hundreds of invite emails don't block the request or trip the provider's rate
 * limits. Failed sends are retried on later ticks up to MAX_ATTEMPTS.
 */
@Injectable()
export class SendMemberInvitesJob {
  private readonly logger = new Logger(SendMemberInvitesJob.name);

  constructor(
    private readonly members: MembersRepository,
    private readonly email: EmailService,
    private readonly lock: CronLockService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Claims one outbox row (Redis SET NX) so it is sent once even if two runs overlap, then re-reads it:
   * a run holding an old list must not send an invite another run already sent.
   */
  private async claim(inviteId: string): Promise<boolean> {
    const key = claimKey(inviteId);
    if ((await this.redis.getClient().set(key, '1', 'EX', CLAIM_SECONDS, 'NX')) !== 'OK') return false;
    if (await this.members.isInvitePending(inviteId)) return true;
    await this.release(inviteId);
    return false;
  }

  /** A failed send frees the row for the next tick's retry. */
  private async release(inviteId: string): Promise<void> {
    await this.redis.getClient().del(claimKey(inviteId));
  }

  @Cron(CRON_SCHEDULE.MEMBER_INVITE_SEND)
  async run(): Promise<void> {
    await this.lock.withLock(LOCK_KEY, CRON_LOCK_TTL.MEMBER_INVITE_SEND, async () => {
      const pending = await this.members.listPendingInvites(BATCH_SIZE, MAX_ATTEMPTS);
      if (pending.length === 0) return;

      const start = Date.now();
      let sent = 0;

      for (const invite of pending) {
        // listPendingInvites only returns rows that still hold a link; this narrows the type.
        if (!invite.token) continue;
        // The cron lock stops overlapping runs; the claim also covers a run that outlived its lock.
        if (!(await this.claim(invite.id))) continue;
        try {
          const delivered = await this.email.sendMemberInvite({
            to: invite.email,
            fullName: invite.fullName,
            gymName: invite.gym.name,
            gymCode: invite.gym.code,
            gymLogoUrl: invite.gym.profile?.logoUrl,
            gymAccent: invite.gym.profile?.primaryColor,
            token: invite.token,
          });
          if (!delivered) {
            await this.members.markInviteFailed(invite.id);
            await this.release(invite.id);
            continue;
          }
          await this.members.markInviteSent(invite.id);
          sent++;
        } catch (err) {
          await this.members.markInviteFailed(invite.id);
          await this.release(invite.id);
          this.logger.warn(`invite send failed invite=${invite.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      this.logger.log(`sent ${sent}/${pending.length} member invites in ${Date.now() - start}ms`);
    });
  }
}

function claimKey(inviteId: string): string {
  return `invite-outbox:claim:${inviteId}`;
}
