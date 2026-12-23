import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { MemberStatus } from '../../../../common/enums';
import { addDays, localDate } from '../../../../common/time/local-date';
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
   * received the given notification type today.
   */
  async findInactiveMembersWithTokens(inactiveDays: number, notificationType: string) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - inactiveDays);
    cutoff.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const members = await this.prisma.gymMember.findMany({
      where: {
        status: 'ACTIVE',
        user: {
          deviceTokens: { some: {} },
          notificationLogs: {
            none: {
              type: notificationType,
              sentDate: { gte: today, lt: tomorrow },
            },
          },
        },
        OR: [
          { checkIns: { none: {} } },
          {
            checkIns: {
              none: { checkedInAt: { gte: cutoff } },
            },
          },
        ],
      },
      select: {
        gymId: true,
        gym: { select: { name: true } },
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
        tokens: tokensForGym(m.user.deviceTokens, m.gymId),
      }))
      .filter((m) => m.tokens.length > 0);
  }

  /**
   * Returns active members whose membership expires exactly `daysUntilExpiry`
   * days from today (today in each gym's timezone), who have at least one registered
   * device token, and have not received the given notification type today.
   */
  async findMembersExpiringSoonWithTokens(
    daysUntilExpiry: number,
    notificationType: string,
    now: Date = new Date(),
  ) {
    // One target date per gym timezone in use (a handful), so each gym counts from its own today.
    const zones = await this.prisma.gym.findMany({ distinct: ['timezone'], select: { timezone: true } });
    if (zones.length === 0) return [];
    // A zone Intl can't read (a bad gyms.timezone) is skipped, so one gym can't stop the reminders for all of them.
    const expiresOnTarget = zones.filter(({ timezone }) => isValidTimeZone(timezone)).map(({ timezone }) => ({
      gym: { timezone },
      expiryDate: expiryDateValue(addDays(localDate(now, timezone), daysUntilExpiry)),
    }));
    if (expiresOnTarget.length === 0) return [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const members = await this.prisma.gymMember.findMany({
      where: {
        status: MemberStatus.ACTIVE,
        OR: expiresOnTarget,
        user: {
          deviceTokens: { some: {} },
          notificationLogs: {
            none: {
              type: notificationType,
              sentDate: { gte: today, lt: tomorrow },
            },
          },
        },
      },
      select: {
        expiryDate: true,
        gymId: true,
        gym: { select: { name: true } },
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
        tokens: tokensForGym(m.user.deviceTokens, m.gymId),
      }))
      .filter((m) => m.tokens.length > 0);
  }

  async logNotification(userId: string, type: string): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    await this.prisma.notificationLog.upsert({
      where: { userId_type_sentDate: { userId, type, sentDate: today } },
      create: { userId, type, sentDate: today },
      update: { sentAt: new Date() },
    });
  }
}
