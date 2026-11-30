import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

/** Kept apart from WorkoutContext's 'workout-idle-check'. Reusing one id makes a new schedule replace the old. */
export const REST_TIMER_NOTIFICATION_ID = 'rest-timer';
/** `data.type` on the notification: the foreground handler hides it and a tap opens the workout. */
export const REST_TIMER_TYPE = 'rest-timer';
const ANDROID_CHANNEL_ID = 'rest-timer';

export type AlertPermission = 'granted' | 'denied' | 'undetermined';

let channelReady: Promise<void> | null = null;

/** Android shows the permission prompt only once a channel exists, and timers should be loud. */
function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady ??= Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Rest timer',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  })
    .then(() => undefined)
    .catch(() => {
      channelReady = null;
    });
  return channelReady;
}

export async function getAlertPermission(): Promise<AlertPermission> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'undetermined';
  }
}

/** Asks once, when it has never been asked. A member who said no isn't asked again. */
export async function requestAlertPermissionIfUndetermined(): Promise<AlertPermission> {
  await ensureChannel();
  const current = await getAlertPermission();
  if (current !== 'undetermined') return current;
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'undetermined';
  }
}

/**
 * Schedules "Rest over" for `endsAt`, replacing any earlier one. Without permission it does nothing; the in-app
 * timer still runs.
 */
export async function scheduleRestNotification(endsAt: string, nextExerciseName: string | null): Promise<void> {
  if ((await getAlertPermission()) !== 'granted') return;
  await ensureChannel();
  const seconds = Math.max(1, Math.round((new Date(endsAt).getTime() - Date.now()) / 1000));
  await Notifications.scheduleNotificationAsync({
    identifier: REST_TIMER_NOTIFICATION_ID,
    content: {
      title: 'Rest over',
      body: nextExerciseName ? `Next set: ${nextExerciseName}` : 'Time for your next set',
      sound: true,
      data: { type: REST_TIMER_TYPE },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
    },
  }).catch(() => {});
}

export function cancelRestNotification(): void {
  Notifications.cancelScheduledNotificationAsync(REST_TIMER_NOTIFICATION_ID).catch(() => {});
}
