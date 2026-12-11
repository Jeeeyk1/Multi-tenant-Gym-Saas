import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { memberService } from './member.service';
import { getAccessToken } from './api';
import { REST_TIMER_TYPE, isWorkoutScreenFocused, notifyRestTimerTap } from '../lib/rest-timer-notification';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // On the workout screen the rest bar is the alert; anywhere else in the app the banner still shows.
    const data = notification.request.content.data as { type?: string } | undefined;
    const show = !(data?.type === REST_TIMER_TYPE && isWorkoutScreenFocused());
    return {
      shouldShowAlert: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
      shouldShowBanner: show,
      shouldShowList: show,
    };
  },
});

type NotificationData = { screen?: string; type?: string; conversationId?: string; name?: string } | undefined;

/**
 * Subscribe to notification taps while the app is running. When the user taps a push, we route by the
 * `screen` field in the notification's `data` payload (set server-side). Returns an unsubscribe function.
 */
export function subscribeToNotificationTaps(): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    routeFromNotification(response.notification.request.content.data as NotificationData);
  });
  return () => subscription.remove();
}

/**
 * The tap that launched the app from cold. Call it once the root navigator is mounted, or the navigation is lost.
 */
export async function handleLaunchNotificationResponse(): Promise<void> {
  const response = await Notifications.getLastNotificationResponseAsync().catch(() => null);
  if (!response) return;
  routeFromNotification(response.notification.request.content.data as NotificationData);
}

function routeFromNotification(data: NotificationData) {
  if (data?.type === REST_TIMER_TYPE) {
    // ActiveWorkoutProvider opens the workout once it knows one is active for a signed-in member.
    notifyRestTimerTap();
    return;
  }
  if (!data?.screen) return;
  switch (data.screen) {
    case 'membership':
      router.push('/(member)/membership');
      return;
    // A join request was approved: open that channel.
    case 'channel':
      if (data.conversationId) {
        router.push({ pathname: '/(member)/channels/[id]', params: { id: data.conversationId, name: data.name ?? '' } });
      } else {
        router.push('/(member)/(tabs)/chat');
      }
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
  // Remembered so sign-out can remove it, also after the app restarts.
  await SecureStore.setItemAsync(PUSH_REGISTRATION_KEY, JSON.stringify({ gymId, token } satisfies PushRegistration));
}

const PUSH_REGISTRATION_KEY = 'push_registration';

interface PushRegistration {
  gymId: string;
  token: string;
}

/**
 * Removes this device's push token from the member's account, so a signed-out phone gets no more pushes.
 * Call before the session tokens are cleared. Best effort: any failure (including a 404 from an API without
 * the endpoint) is ignored, since sign-out must always finish.
 */
export async function unregisterPushToken(): Promise<void> {
  try {
    const raw = await SecureStore.getItemAsync(PUSH_REGISTRATION_KEY);
    if (!raw) return;
    await SecureStore.deleteItemAsync(PUSH_REGISTRATION_KEY);
    // Without a session (already signed out) the call can't be authorised; don't start a refresh for it.
    if (!(await getAccessToken())) return;
    const { gymId, token } = JSON.parse(raw) as PushRegistration;
    await memberService.unregisterDeviceToken(gymId, token);
  } catch {
    // Best effort.
  }
}
