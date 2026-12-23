import { NotificationsRepository } from './notifications.repository';
import type { PrismaService } from '../../../../common/prisma/prisma.service';

// 17:30 UTC on 23 Dec is 01:30 on 24 Dec in Manila: the server's (UTC) date is a day behind the gym's.
const NOW = new Date('2026-12-23T17:30:00Z');
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

function makePrisma(zones: string[], members: unknown[] = []) {
  return {
    gym: { findMany: jest.fn().mockResolvedValue(zones.map((timezone) => ({ timezone }))) },
    gymMember: { findMany: jest.fn().mockResolvedValue(members) },
    notificationLog: { upsert: jest.fn().mockResolvedValue({}) },
  };
}

const member = (timezone: string) => ({
  gymId: 'gym-1',
  expiryDate: day('2026-12-29'),
  gym: { name: 'Iron Gym', timezone },
  user: { id: 'user-1', fullName: 'Ana Cruz', deviceTokens: [{ token: 'ExponentPushToken[a]', gymId: 'gym-1' }] },
});

describe("NotificationsRepository uses each gym's date", () => {
  it("skips members already notified on their gym's today, and counts inactivity from the gym's midnight", async () => {
    const prisma = makePrisma(['Asia/Manila', 'America/New_York', 'Garbage'], [member('Asia/Manila')]);
    const repo = new NotificationsRepository(prisma as unknown as PrismaService);

    const targets = await repo.findInactiveMembersWithTokens(3, 'ATTENDANCE_REMINDER', NOW);

    const where = prisma.gymMember.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual([
      {
        gym: { timezone: 'Asia/Manila' },
        user: { notificationLogs: { none: { type: 'ATTENDANCE_REMINDER', sentDate: day('2026-12-24') } } },
        // No check-in since Manila midnight of 21 Dec.
        checkIns: { none: { checkedInAt: { gte: new Date('2026-12-20T16:00:00Z') } } },
      },
      {
        // 12:30 on 23 Dec in New York.
        gym: { timezone: 'America/New_York' },
        user: { notificationLogs: { none: { type: 'ATTENDANCE_REMINDER', sentDate: day('2026-12-23') } } },
        checkIns: { none: { checkedInAt: { gte: new Date('2026-12-20T05:00:00Z') } } },
      },
    ]);
    expect(targets).toEqual([
      { userId: 'user-1', fullName: 'Ana Cruz', gymName: 'Iron Gym', sentDate: '2026-12-24', tokens: ['ExponentPushToken[a]'] },
    ]);
  });

  it("skips members already warned on their gym's today", async () => {
    const prisma = makePrisma(['Asia/Manila'], [member('Asia/Manila')]);
    const repo = new NotificationsRepository(prisma as unknown as PrismaService);

    const targets = await repo.findMembersExpiringSoonWithTokens(5, 'MEMBERSHIP_EXPIRY_WARNING', NOW);

    expect(prisma.gymMember.findMany.mock.calls[0][0].where.OR).toEqual([
      {
        gym: { timezone: 'Asia/Manila' },
        expiryDate: day('2026-12-29'),
        user: { notificationLogs: { none: { type: 'MEMBERSHIP_EXPIRY_WARNING', sentDate: day('2026-12-24') } } },
      },
    ]);
    expect(targets[0].sentDate).toBe('2026-12-24');
  });

  it('queries nothing when no gym has a zone it can read', async () => {
    const prisma = makePrisma(['Garbage']);
    const repo = new NotificationsRepository(prisma as unknown as PrismaService);

    await expect(repo.findInactiveMembersWithTokens(3, 'ATTENDANCE_REMINDER', NOW)).resolves.toEqual([]);
    expect(prisma.gymMember.findMany).not.toHaveBeenCalled();
  });

  it('logs a send on the date it is given, as a DATE value', async () => {
    const prisma = makePrisma([]);
    const repo = new NotificationsRepository(prisma as unknown as PrismaService);

    await repo.logNotification('user-1', 'ATTENDANCE_REMINDER', '2026-12-24');

    expect(prisma.notificationLog.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_type_sentDate: { userId: 'user-1', type: 'ATTENDANCE_REMINDER', sentDate: day('2026-12-24') } },
        create: { userId: 'user-1', type: 'ATTENDANCE_REMINDER', sentDate: day('2026-12-24') },
      }),
    );
  });
});
