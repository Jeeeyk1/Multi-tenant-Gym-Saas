import { Injectable, Logger } from '@nestjs/common';
import type Expo from 'expo-server-sdk';
import type { ExpoPushMessage } from 'expo-server-sdk';
import { ChannelsRepository } from '../infrastructure/persistence/channels.repository';

export const CHANNEL_JOIN_APPROVED_TYPE = 'CHANNEL_JOIN_APPROVED';
/** The app opens this screen when the push is tapped (apps/mobile/src/services/push.service.ts). */
const CHANNEL_SCREEN = 'channel';
// Expo's error messages can quote the device token; it must never reach the logs.
const PUSH_TOKEN_PATTERN = /Expo(nent)?PushToken\[[^\]]*\]/g;

/**
 * Push notification when staff approve someone's request to join a channel. An open app already gets the
 * `channel.request` socket event; this reaches a closed one. Never throws (the approval is already saved),
 * so callers fire it with `void`. There are no notification preferences yet, so it always sends.
 */
@Injectable()
export class ChannelJoinNotifier {
  private readonly logger = new Logger(ChannelJoinNotifier.name);
  private expo: Expo | null = null;

  constructor(private readonly repo: ChannelsRepository) {}

  // Loaded on first use, like BadgeNotifier: the SDK is ESM and this keeps the chat module loadable in Jest.
  private async client(): Promise<{ expo: Expo; isToken: (t: string) => boolean }> {
    const { default: ExpoClient } = await import('expo-server-sdk');
    this.expo ??= new ExpoClient();
    return { expo: this.expo, isToken: (t) => ExpoClient.isExpoPushToken(t) };
  }

  async notifyApproved(gymId: string, userId: string, channel: { id: string; name: string | null }): Promise<void> {
    try {
      const target = await this.repo.findPushTargets(userId, gymId);
      if (target.tokens.length === 0) return;
      const { expo, isToken } = await this.client();
      const tokens = target.tokens.filter(isToken);
      if (tokens.length === 0) return;

      const name = channel.name ?? 'the channel';
      const messages: ExpoPushMessage[] = tokens.map((to) => ({
        to,
        title: target.gymName || "You're in!",
        body: `You're in! You can now chat in ${name}.`,
        data: { type: CHANNEL_JOIN_APPROVED_TYPE, screen: CHANNEL_SCREEN, conversationId: channel.id, name },
      }));
      let rejected = 0;
      for (const chunk of expo.chunkPushNotifications(messages)) {
        const tickets = await expo.sendPushNotificationsAsync(chunk);
        for (const ticket of tickets) {
          if (ticket.status !== 'error') continue;
          rejected++;
          const msg = ticket.message.replace(PUSH_TOKEN_PATTERN, '[token]');
          this.logger.warn(`channel join push rejected user=${userId} error=${ticket.details?.error ?? 'unknown'} msg=${msg}`);
        }
      }
      this.logger.log(`channel join push sent gym=${gymId} channel=${channel.id} user=${userId} devices=${tokens.length} rejected=${rejected}`);
    } catch (err) {
      this.logger.error(`channel join push failed gym=${gymId} channel=${channel.id} user=${userId}`, err instanceof Error ? err.stack : String(err));
    }
  }
}
