import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import Expo, { type ExpoPushMessage } from 'expo-server-sdk';
import { NotificationsRepository } from '../infrastructure/persistence/notifications.repository';
import { CronLockService } from '../../../cron/shared/cron-lock.service';
import { CRON_LOCK_TTL, CRON_SCHEDULE, MEMBER_PUSH_TIME_ZONE } from '../../../config/cron.config';

const NOTIFICATION_TYPE = 'MEMBERSHIP_EXPIRY_WARNING';
const LOCK_KEY = 'lock:cron:membership-expiry-warning';
const DAYS_BEFORE_EXPIRY = 5;

@Injectable()
export class MembershipExpiryWarningJob {
  private readonly logger = new Logger(MembershipExpiryWarningJob.name);
  private readonly expo = new Expo();

  constructor(
    private readonly notificationsRepository: NotificationsRepository,
    private readonly lock: CronLockService,
  ) {}

  @Cron(CRON_SCHEDULE.MEMBERSHIP_EXPIRY_WARNING, { timeZone: MEMBER_PUSH_TIME_ZONE })
  async run(): Promise<void> {
    // Every API instance fires this cron; only the one that takes the lock sends.
    await this.lock.withLock(LOCK_KEY, CRON_LOCK_TTL.MEMBERSHIP_EXPIRY_WARNING, () => this.send(), {
      holdUntilExpiry: true,
    });
  }

  private async send(): Promise<void> {
    this.logger.log('Running membership expiry warning job…');

    const targets = await this.notificationsRepository.findMembersExpiringSoonWithTokens(
      DAYS_BEFORE_EXPIRY,
      NOTIFICATION_TYPE,
    );

    if (targets.length === 0) {
      this.logger.log('No members with imminent expiry to notify.');
      return;
    }

    const messages: ExpoPushMessage[] = [];

    for (const target of targets) {
      for (const token of target.tokens) {
        if (!Expo.isExpoPushToken(token)) {
          this.logger.warn(`Skipping an invalid Expo push token for user ${target.userId}`);
          continue;
        }
        messages.push({
          to: token,
          title: target.gymName,
          body: `Hey ${target.fullName.split(' ')[0]}, your membership expires in ${DAYS_BEFORE_EXPIRY} days. Tap to view details.`,
          data: { type: NOTIFICATION_TYPE, screen: 'membership' },
        });
      }
    }

    if (messages.length === 0) {
      this.logger.log('No valid tokens to send to.');
      return;
    }

    const chunks = this.expo.chunkPushNotifications(messages);

    for (const chunk of chunks) {
      try {
        const receipts = await this.expo.sendPushNotificationsAsync(chunk);
        this.logger.log(`Sent chunk: ${receipts.length} receipts`);
      } catch (err) {
        this.logger.error('Failed to send push chunk', err);
      }
    }

    // One log per member, on their gym's date (a member of two gyms is logged once, under the first).
    const notified = new Map<string, string>();
    for (const t of targets) if (!notified.has(t.userId)) notified.set(t.userId, t.sentDate);
    await Promise.all(
      [...notified].map(([userId, sentDate]) =>
        this.notificationsRepository.logNotification(userId, NOTIFICATION_TYPE, sentDate),
      ),
    );

    this.logger.log(`Membership expiry warnings sent to ${notified.size} users.`);
  }
}
