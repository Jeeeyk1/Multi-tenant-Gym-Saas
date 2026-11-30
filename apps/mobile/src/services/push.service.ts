import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { memberService } from './member.service';
import { REST_TIMER_TYPE } from '../lib/rest-timer-notification';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // With the app open, the rest bar gives its own haptic and cue, so the banner would only repeat it.
    const data = notification.request.content.data as { type?: string } | undefined;
    const show = data?.type !== REST_TIMER_TYPE;
    return {
      shouldShowAlert: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
      shouldShowBanner: show,
      shouldShowList: show,
    };
  },
});

/**
 * Subscribe to notification taps. When the user taps a push, we route by the
 * `screen` field in the notification's `data` payload (set server-side).
 * Returns an unsubscribe function for cleanup.
 */
export function subscribeToNotificationTaps(): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as
      | { screen?: string; type?: string }
      | undefined;
    routeFromNotification(data);
  });

  // Also handle the case where the app was launched cold from a push.
  Notifications.getLastNotificationResponseAsync().then((response) => {
    if (!response) return;
    const data = response.notification.request.content.data as
      | { screen?: string; type?: string }
      | undefined;
    routeFromNotification(data);
  });

  return () => subscription.remove();
}

function routeFromNotification(data: { screen?: string; type?: string } | undefined) {
  if (data?.type === REST_TIMER_TYPE) {
    // `navigate` goes back to the workout if it's already open rather than stacking another. Cleared so a later
    // cold start isn't sent back to a workout that has ended.
    router.navigate('/(member)/active-workout');
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
    return;
  }
  if (!data?.screen) return;
  switch (data.screen) {
    case 'membership':
      router.push('/(member)/membership');
      return;
    default:
      return;
  }
}

export async function registerPushToken(gymId: string): Promise<void> {
  // Push tokens only exist on physical devices
  if (!Device.isDevice) return;

  type PermResult = { granted: boolean };
  const existing = (await Notifications.getPermissionsAsync()) as unknown as PermResult;

  if (!existing.granted) {
    const requested = (await Notifications.requestPermissionsAsync()) as unknown as PermResult;
    if (!requested.granted) return;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';

  await memberService.registerDeviceToken(gymId, token, platform);
}
