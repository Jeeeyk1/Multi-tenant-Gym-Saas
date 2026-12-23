import { AttendanceReminderJob } from './attendance-reminder.job';
import type { CronLockService } from '../../../cron/shared/cron-lock.service';
import type { NotificationsRepository } from '../infrastructure/persistence/notifications.repository';
import { CRON_LOCK_TTL } from '../../../config/cron.config';

const mockSend = jest.fn();

jest.mock('expo-server-sdk', () => {
  const MockExpo = jest.fn().mockImplementation(() => ({
    chunkPushNotifications: (messages: unknown[]) => [messages],
    sendPushNotificationsAsync: mockSend,
  }));
  Object.assign(MockExpo, { isExpoPushToken: (token: string) => token.startsWith('ExponentPushToken[') });
  return { __esModule: true, default: MockExpo };
});

function makeLock(acquired = true): jest.Mocked<CronLockService> {
  return {
    withLock: jest.fn(async (_key, _ttl, fn) => {
      if (acquired) await fn();
    }),
  } as unknown as jest.Mocked<CronLockService>;
}

function makeRepo(): jest.Mocked<NotificationsRepository> {
  return {
    findInactiveMembersWithTokens: jest.fn().mockResolvedValue([]),
    findMembersExpiringSoonWithTokens: jest.fn().mockResolvedValue([]),
    logNotification: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<NotificationsRepository>;
}

const target = {
  userId: 'user-1',
  fullName: 'Ana Cruz',
  gymName: 'Iron Gym',
  tokens: ['ExponentPushToken[abc]', 'not-a-token'],
  sentDate: '2026-12-24',
};

describe('AttendanceReminderJob', () => {
  beforeEach(() => {
    mockSend.mockReset().mockResolvedValue([{ status: 'ok' }]);
  });

  it('runs under the cron lock and keeps it until it expires', async () => {
    const lock = makeLock();
    await new AttendanceReminderJob(makeRepo(), lock).run();

    expect(lock.withLock).toHaveBeenCalledWith(
      'lock:cron:attendance-reminder',
      CRON_LOCK_TTL.ATTENDANCE_REMINDER,
      expect.any(Function),
      { holdUntilExpiry: true },
    );
  });

  it('sends nothing when another instance holds the lock', async () => {
    const repo = makeRepo();
    await new AttendanceReminderJob(repo, makeLock(false)).run();

    expect(repo.findInactiveMembersWithTokens).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
    expect(repo.logNotification).not.toHaveBeenCalled();
  });

  it('pushes to valid tokens and logs each notified member once', async () => {
    const repo = makeRepo();
    repo.findInactiveMembersWithTokens.mockResolvedValue([target] as never);

    await new AttendanceReminderJob(repo, makeLock()).run();

    expect(mockSend).toHaveBeenCalledTimes(1);
    const [messages] = mockSend.mock.calls[0];
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ to: 'ExponentPushToken[abc]', title: 'Iron Gym', data: { type: 'ATTENDANCE_REMINDER' } });
    expect(repo.logNotification).toHaveBeenCalledTimes(1);
    expect(repo.logNotification).toHaveBeenCalledWith('user-1', 'ATTENDANCE_REMINDER', '2026-12-24');
  });

  it('does nothing when there is no one to notify', async () => {
    const repo = makeRepo();
    await new AttendanceReminderJob(repo, makeLock()).run();

    expect(mockSend).not.toHaveBeenCalled();
    expect(repo.logNotification).not.toHaveBeenCalled();
  });
});

describe('AttendanceReminderJob schedule', () => {
  it('runs at the gym-local morning hour in Asia/Manila, not UTC', () => {
    const options = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', AttendanceReminderJob.prototype.run);
    expect(options).toMatchObject({ cronTime: '0 8 * * *', timeZone: 'Asia/Manila' });
  });
});
