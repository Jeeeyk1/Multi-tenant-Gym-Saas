/**
 * Stands in for expo-server-sdk in the integration tests (jest-int.config.js maps the module here):
 * the real package is ESM-only, and pushes must never leave the test run anyway.
 */
export type ExpoPushMessage = { to: string; title?: string; body?: string; data?: Record<string, unknown> };

export default class Expo {
  static isExpoPushToken(token: string): boolean {
    return /^Expo(nent)?PushToken\[.+\]$/.test(token);
  }

  chunkPushNotifications(messages: ExpoPushMessage[]): ExpoPushMessage[][] {
    return [messages];
  }

  async sendPushNotificationsAsync(messages: ExpoPushMessage[]) {
    return messages.map(() => ({ status: 'ok' as const, id: 'integration-test' }));
  }
}
