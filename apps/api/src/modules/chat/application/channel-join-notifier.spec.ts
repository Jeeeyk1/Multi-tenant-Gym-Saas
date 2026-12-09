import { Logger } from '@nestjs/common';
import { ChannelJoinNotifier, CHANNEL_JOIN_APPROVED_TYPE } from './channel-join-notifier';
import type { ChannelsRepository } from '../infrastructure/persistence/channels.repository';

const sendPushNotificationsAsync = jest.fn();
const chunkPushNotifications = jest.fn((messages: unknown[]) => [messages]);

jest.mock('expo-server-sdk', () => {
  const Client = jest.fn().mockImplementation(() => ({ sendPushNotificationsAsync, chunkPushNotifications }));
  (Client as unknown as { isExpoPushToken: (t: string) => boolean }).isExpoPushToken = (t: string) =>
    t.startsWith('ExponentPushToken[');
  return { __esModule: true, default: Client };
});

const repo = { findPushTargets: jest.fn() } as unknown as jest.Mocked<ChannelsRepository>;
const channel = { id: 'ch-1', name: 'Runners' };

describe('ChannelJoinNotifier', () => {
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    sendPushNotificationsAsync.mockResolvedValue([{ status: 'ok', id: 't-1' }]);
  });

  it('pushes "You\'re in!" to every valid device, with what the app needs to open the channel', async () => {
    repo.findPushTargets.mockResolvedValue({ gymName: 'Dev Gym', tokens: ['ExponentPushToken[aaa]', 'not-a-token'] });

    await new ChannelJoinNotifier(repo).notifyApproved('gym-1', 'u-1', channel);

    expect(repo.findPushTargets).toHaveBeenCalledWith('u-1', 'gym-1');
    expect(sendPushNotificationsAsync).toHaveBeenCalledWith([
      {
        to: 'ExponentPushToken[aaa]',
        title: 'Dev Gym',
        body: "You're in! You can now chat in Runners.",
        data: { type: CHANNEL_JOIN_APPROVED_TYPE, screen: 'channel', conversationId: 'ch-1', name: 'Runners' },
      },
    ]);
  });

  it('sends nothing when the person has no devices', async () => {
    repo.findPushTargets.mockResolvedValue({ gymName: 'Dev Gym', tokens: [] });
    await new ChannelJoinNotifier(repo).notifyApproved('gym-1', 'u-1', channel);
    expect(sendPushNotificationsAsync).not.toHaveBeenCalled();
  });

  it("logs Expo's rejections without the device token", async () => {
    repo.findPushTargets.mockResolvedValue({ gymName: 'Dev Gym', tokens: ['ExponentPushToken[secret]'] });
    sendPushNotificationsAsync.mockResolvedValue([
      { status: 'error', message: '"ExponentPushToken[secret]" is not registered', details: { error: 'DeviceNotRegistered' } },
    ]);
    await new ChannelJoinNotifier(repo).notifyApproved('gym-1', 'u-1', channel);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('DeviceNotRegistered'));
    expect(warn.mock.calls[0][0]).not.toContain('secret');
  });

  it('never throws: the approval is already saved', async () => {
    repo.findPushTargets.mockRejectedValue(new Error('db down'));
    await expect(new ChannelJoinNotifier(repo).notifyApproved('gym-1', 'u-1', channel)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});
