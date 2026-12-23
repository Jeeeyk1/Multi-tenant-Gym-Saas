import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { MemberStatus } from '../../../../common/enums';
import { addDays, localDate, startOfLocalDayUtc } from '../../../../common/time/local-date';
import { isValidTimeZone } from '../../../../common/time/time-zone';
import { expiryDateValue } from '../../../members/domain/membership-expiry';

/** A gym's pushes go to devices registered at that gym, plus tokens from before tokens recorded a gym. */
function tokensForGym(tokens: { token: string; gymId: string | null }[], gymId: string): string[] {
  return tokens.filter((t) => t.gymId === gymId || t.gymId === null).map((t) => t.token);
}

@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns active members who have not checked in for `inactiveDays` or more
   * and have at least one registered device token, excluding those who already
   * received the given notification type today. Days are each gym's (`gyms.timezone`): the inactivity cutoff is
   * the gym's midnight `inactiveDays` ago, and `sentDate` (the gym's today) is what to log the send under.
   */
  async findInactiveMembersWithTokens(inactiveDays: number, notificationType: string, now: Date = new Date()) {
    const zones = await this.readableZones();
    if (zones.length === 0) return [];

    const members = await this.prisma.gymMember.findMany({
      where: {
        status: MemberStatus.ACTIVE,
        user: { deviceTokens: { some: {} } },
        OR: zones.map((timezone) => {
          const today = localDate(now, timezone);
          return {
            gym: { timezone },
            user: { notificationLogs: { none: { type: notificationType, sentDate: expiryDateValue(today) } } },
            checkIns: { none: { checkedInAt: { gte: startOfLocalDayUtc(addDays(today, -inactiveDays), timezone) } } },
          };
        }),
      },
      select: {
        gymId: true,
        gym: { select: { name: true, timezone: true } },
        user: {
          select: {
            id: true,
            fullName: true,
            deviceTokens: { select: { token: true, gymId: true } },
          },
        },
      },
    });

    return members
      .map((m) => ({
        userId: m.user.id,
        fullName: m.user.fullName,
        gymName: m.gym.name,
        sentDate: localDate(now, m.gym.timezone),
        tokens: tokensForGym(m.user.deviceTokens, m.gymId),
      }))
      .filter((m) => m.tokens.length > 0);
  }

  /**
   * Returns active members whose membership expires exactly `daysUntilExpiry`
   * days from today (today in each gym's timezone), who have at least one registered
   * device token, and have not received the given notification type today (the gym's today, also returned as
   * `sentDate` to log the send under).
   */
  async findMembersExpiringSoonWithTokens(
    daysUntilExpiry: number,
    notificationType: string,
    now: Date = new Date(),
  ) {
    // One target date per gym timezone in use (a handful), so each gym counts from its own today.
    const zones = await this.readableZones();
    if (zones.length === 0) return [];

    const members = await this.prisma.gymMember.findMany({
      where: {
        status: MemberStatus.ACTIVE,
        user: { deviceTokens: { some: {} } },
        OR: zones.map((timezone) => {
          const today = localDate(now, timezone);
          return {
            gym: { timezone },
            expiryDate: expiryDateValue(addDays(today, daysUntilExpiry)),
            user: { notificationLogs: { none: { type: notificationType, sentDate: expiryDateValue(today) } } },
          };
        }),
      },
      select: {
        expiryDate: true,
        gymId: true,
        gym: { select: { name: true, timezone: true } },
        user: {
          select: {
            id: true,
            fullName: true,
            deviceTokens: { select: { token: true, gymId: true } },
          },
        },
      },
    });

    return members
      .map((m) => ({
        userId: m.user.id,
        fullName: m.user.fullName,
        gymName: m.gym.name,
        expiryDate: m.expiryDate,
        sentDate: localDate(now, m.gym.timezone),
        tokens: tokensForGym(m.user.deviceTokens, m.gymId),
      }))
      .filter((m) => m.tokens.length > 0);
  }

  /** Records a send on `sentDate` (YYYY-MM-DD, the member's gym's today, from the finders above). */
  async logNotification(userId: string, type: string, sentDate: string): Promise<void> {
    const day = expiryDateValue(sentDate);
    await this.prisma.notificationLog.upsert({
      where: { userId_type_sentDate: { userId, type, sentDate: day } },
      create: { userId, type, sentDate: day },
      update: { sentAt: new Date() },
    });
  }

  /**
   * The gym timezones in use. A zone Intl can't read (a bad gyms.timezone) is skipped, so one gym can't stop the
   * pushes for all of them.
   */
  private async readableZones(): Promise<string[]> {
    const zones = await this.prisma.gym.findMany({ distinct: ['timezone'], select: { timezone: true } });
    return zones.map(({ timezone }) => timezone).filter((timezone) => isValidTimeZone(timezone));
  }
}
