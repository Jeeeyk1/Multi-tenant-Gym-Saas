import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { createRestAlertScheduler, type RestAlertTarget } from './rest-alert-scheduler';

/** Kept apart from WorkoutContext's 'workout-idle-check'. Reusing one id makes a new schedule replace the old. */
export const REST_TIMER_NOTIFICATION_ID = 'rest-timer';
/** `data.type` on the notification: hidden while the workout screen is open, and a tap opens the workout. */
export const REST_TIMER_TYPE = 'rest-timer';
const ANDROID_CHANNEL_ID = 'rest-timer';

/** `askable`: not allowed yet, but the system will still show the prompt (Android 13+ starts here). */
export type AlertPermission = 'granted' | 'askable' | 'blocked';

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
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    return canAskAgain ? 'askable' : 'blocked';
  } catch {
    return 'blocked';
  }
}

/** Shows the system prompt whenever the system still allows it; a member who blocked alerts isn't asked again. */
export async function requestAlertPermission(): Promise<AlertPermission> {
  await ensureChannel();
  const current = await getAlertPermission();
  if (current !== 'askable') return current;
  try {
    await Notifications.requestPermissionsAsync();
  } catch {
    // Treated as still not granted below.
  }
  return getAlertPermission();
}

const scheduler = createRestAlertScheduler({
  isAllowed: async () => (await getAlertPermission()) === 'granted',
  schedule: async (target) => {
    await ensureChannel();
    const seconds = Math.max(1, Math.round((new Date(target.endsAt).getTime() - Date.now()) / 1000));
    await Notifications.scheduleNotificationAsync({
      identifier: REST_TIMER_NOTIFICATION_ID,
      content: {
        title: 'Rest over',
        body: target.nextExerciseName ? `Next set: ${target.nextExerciseName}` : 'Time for your next set',
        sound: true,
        data: { type: REST_TIMER_TYPE },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
      },
    });
  },
  // Removes the pending one and any "Rest over" still sitting in the tray.
  cancel: async () => {
    await Promise.all([
      Notifications.cancelScheduledNotificationAsync(REST_TIMER_NOTIFICATION_ID),
      Notifications.dismissNotificationAsync(REST_TIMER_NOTIFICATION_ID),
    ]);
  },
});

/** Makes the scheduled alert match `target` (null: none). Calls are applied in order; only the latest counts. */
export function syncRestAlert(target: RestAlertTarget | null): Promise<void> {
  return scheduler.sync(target);
}

// While the workout screen is open, its rest bar is the alert, so the banner is hidden there only.
let workoutScreenFocused = false;
export function setWorkoutScreenFocused(focused: boolean): void {
  workoutScreenFocused = focused;
}
export function isWorkoutScreenFocused(): boolean {
  return workoutScreenFocused;
}

// A tap can arrive before anything can act on it (a cold start), so it waits here until a handler registers.
let tapHandler: (() => void) | null = null;
let pendingTap = false;
export function notifyRestTimerTap(): void {
  if (tapHandler) tapHandler();
  else pendingTap = true;
}
export function onRestTimerTap(handler: () => void): () => void {
  tapHandler = handler;
  if (pendingTap) {
    pendingTap = false;
    handler();
  }
  return () => {
    if (tapHandler === handler) tapHandler = null;
  };
}
