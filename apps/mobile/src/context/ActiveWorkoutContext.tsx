import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useAuth } from './AuthContext';
import { useWorkout } from './WorkoutContext';
import { useLogWorkoutSession } from '../hooks/workouts';
import { healthKitService } from '../services/healthkit.service';
import type { ApiErrorFields } from '../services/api';
import type { ExerciseProgress } from '../types';
import { RoutineErrorCode, SessionErrorCode } from '../constants/enums';
import { STALE_WORKOUT_HOURS, STALE_WORKOUT_MAX_HOURS } from '../constants/workout-limits';
import { formatApiError, isRetryableError } from '../lib/format-error';
import { haptic } from '../lib/haptics';
import {
  getAlertPermission,
  onRestTimerTap,
  requestAlertPermission,
  syncRestAlert,
  type AlertPermission,
} from '../lib/rest-timer-notification';
import {
  activeWorkoutReducer,
  createWorkout,
  currentExerciseKey,
  doneSetCount,
  lastCompletedAt,
  migrateStoredWorkout,
  restRemainingSeconds,
  toSessionInput,
  workoutTitle,
  withExpiredRestCleared,
  workoutTotals,
  type ActiveWorkout,
  type ActiveWorkoutAction,
  type FinishState,
  type StartExercise,
  type WorkoutSource,
} from '../components/workout/active-workout';

const STORAGE_PREFIX = 'activeWorkout:v1:';
const WRITE_DEBOUNCE_MS = 500;
/** Finishing waits this long for HealthKit's calories and heart rate before saving without them. */
const HEALTH_READ_TIMEOUT_MS = 5_000;
const MS_PER_HOUR = 3_600_000;
const ACTIVE_WORKOUT_PATH = '/(member)/active-workout';
/** After a SESSION_SAVE_CONFLICT (another save of this workout is finishing), check again this much later. */
const SAVE_CONFLICT_RETRY_MS = 2000;
/** How long "Rest over" shows on the bar before the rest clears. */
const REST_OVER_HOLD_MS = 1500;
/** A rest that ended longer ago than this (the app was in the background) gets no in-app cue; its alert already went. */
const REST_JUST_ENDED_MS = 2500;

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

/** What the summary shows once the workout has been saved and cleared. */
export interface CompletedWorkout {
  title: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  exercises: number;
  sets: number;
  volumeKg: number;
  caloriesBurned: number | null;
  avgHeartRate: number | null;
  /** The API's comparison for each exercise (authoritative), with the exercise's name for display. */
  progress: (ExerciseProgress & { exerciseName: string })[];
}

/** `finishing`: reading HealthKit and saving. The screen locks editing and Discard meanwhile. */
export type SaveStatus = 'idle' | 'finishing' | 'error';

/** The little that Train, Home and the start buttons need; it doesn't change while sets are typed. */
export interface ActiveWorkoutSummary {
  /** False until the stored workout (if any) has been read. Start buttons wait for it. */
  isRestored: boolean;
  isActive: boolean;
  title: string | null;
  /** Finished, but the save hasn't succeeded yet. */
  isUnsaved: boolean;
  /** Whether a rest can alert the member when the phone is locked; null until checked. */
  alertPermission: AlertPermission | null;
}

interface ActiveWorkoutActions {
  /** Returns false when nothing started (not restored yet, or a timed workout is running). */
  start: (params: { source: WorkoutSource; exercises: StartExercise[]; unmatchedNames?: string[] }) => boolean;
  dispatch: (action: ActiveWorkoutAction) => void;
  discard: () => void;
  /** Ends the workout now (or at `endedAt`), reads HealthKit, and saves. */
  finish: (endedAt?: string) => Promise<void>;
  /** Back to logging after a failed save. */
  resume: () => void;
  /** Shows the alert permission prompt when the system still allows it; returns the new state. */
  requestAlerts: () => Promise<AlertPermission>;
  retrySave: () => void;
  clearCompleted: () => void;
}

interface ActiveWorkoutState {
  workout: ActiveWorkout | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  /** False after an error that a retry can't fix (a 4xx); the member can keep editing or discard. */
  canRetry: boolean;
  completed: CompletedWorkout | null;
}

const SummaryContext = createContext<ActiveWorkoutSummary | null>(null);
const ActionsContext = createContext<ActiveWorkoutActions | null>(null);
const StateContext = createContext<ActiveWorkoutState | null>(null);

function required<T>(value: T | null, name: string): T {
  if (!value) throw new Error(`${name} must be used within ActiveWorkoutProvider`);
  return value;
}

export function useActiveWorkoutSummary() {
  return required(useContext(SummaryContext), 'useActiveWorkoutSummary');
}

export function useActiveWorkoutActions() {
  return required(useContext(ActionsContext), 'useActiveWorkoutActions');
}

/** The full workout. Re-renders on every change, so only the active workout screen uses it. */
export function useActiveWorkoutState() {
  return required(useContext(StateContext), 'useActiveWorkoutState');
}

type RootAction = { type: 'replace'; workout: ActiveWorkout | null } | { type: 'edit'; action: ActiveWorkoutAction };

function rootReducer(workout: ActiveWorkout | null, root: RootAction): ActiveWorkout | null {
  if (root.type === 'replace') return root.workout;
  return workout ? activeWorkoutReducer(workout, root.action) : null;
}

async function readHealthMetrics(startedAt: string, endedAt: string) {
  const none = { caloriesBurned: null, avgHeartRate: null };
  if (!healthKitService.isAvailable()) return none;
  const timeout = new Promise<typeof none>((resolve) => setTimeout(() => resolve(none), HEALTH_READ_TIMEOUT_MS));
  return Promise.race([healthKitService.readSessionMetrics(startedAt, endedAt), timeout]);
}

/** `navigate` returns to the screen if it's already showing instead of stacking a second copy. */
function openActiveWorkout() {
  router.navigate(ACTIVE_WORKOUT_PATH);
}

/**
 * The set-by-set workout in progress (the timer-only flow stays in WorkoutContext). It is kept on the phone, per
 * user, so it survives the app being closed, and a finished workout stays there until the save succeeds.
 */
export function ActiveWorkoutProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { activeSession, setOtherWorkoutActive } = useWorkout();
  const { mutateAsync: logSessionAsync } = useLogWorkoutSession();

  const [workout, rootDispatch] = useReducer(rootReducer, null);
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(true);
  const [completed, setCompleted] = useState<CompletedWorkout | null>(null);
  const [alertPermission, setAlertPermission] = useState<AlertPermission | null>(null);
  const [openRequested, setOpenRequested] = useState(false);
  const navigatorReady = Boolean(useRootNavigationState()?.key);

  const workoutRef = useRef(workout);
  const busyRef = useRef(false);
  // Stops automatic retries after an error a retry can't fix.
  const autoRetryRef = useRef(true);
  const stalePromptOpenRef = useRef(false);
  const writeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRestored = restoredFor !== null && restoredFor === userId;

  useEffect(() => {
    workoutRef.current = workout;
  }, [workout]);

  useEffect(() => {
    setOtherWorkoutActive(workout !== null);
  }, [workout, setOtherWorkoutActive]);

  const writeNow = useCallback((next: ActiveWorkout | null, forUser: string) => {
    if (writeTimerRef.current) clearTimeout(writeTimerRef.current);
    writeTimerRef.current = null;
    const key = storageKey(forUser);
    (next ? AsyncStorage.setItem(key, JSON.stringify(next)) : AsyncStorage.removeItem(key)).catch(() => {});
  }, []);

  const replace = useCallback(
    (next: ActiveWorkout | null) => {
      workoutRef.current = next;
      rootDispatch({ type: 'replace', workout: next });
      if (userId) writeNow(next, userId);
    },
    [userId, writeNow],
  );

  const conflictRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveWorkoutRef = useRef<((finished: ActiveWorkout, attempt?: number) => Promise<void>) | null>(null);
  const clearConflictRetry = useCallback(() => {
    if (conflictRetryRef.current) clearTimeout(conflictRetryRef.current);
    conflictRetryRef.current = null;
  }, []);

  const saveWorkout = useCallback(
    async (finished: ActiveWorkout, attempt = 0) => {
      if (!finished.finish || busyRef.current) return;
      busyRef.current = true;
      setSaveStatus('finishing');
      setSaveError(null);
      try {
        const input = toSessionInput(finished, finished.finish);
        let saved;
        try {
          saved = await logSessionAsync(input);
        } catch (err) {
          // The saved workout it came from was deleted meanwhile: keep the sets, drop the link.
          if ((err as ApiErrorFields).code !== RoutineErrorCode.ROUTINE_NOT_FOUND || !input.routineId) throw err;
          rootDispatch({ type: 'edit', action: { type: 'detachRoutine' } });
          saved = await logSessionAsync({ ...input, routineId: undefined });
        }
        const totals = workoutTotals(finished);
        setCompleted({
          title: workoutTitle(finished),
          startedAt: saved.startedAt,
          endedAt: saved.endedAt,
          durationMinutes: saved.durationMinutes,
          exercises: totals.exercises,
          sets: totals.sets,
          volumeKg: totals.volumeKg,
          caloriesBurned: finished.finish.caloriesBurned,
          avgHeartRate: finished.finish.avgHeartRate,
          progress: (saved.progress ?? []).map((p) => ({
            ...p,
            exerciseName: finished.exercises.find((e) => e.exercise.id === p.exerciseId)?.exercise.name ?? 'Exercise',
          })),
        });
        replace(null);
        setSaveStatus('idle');
        haptic.success();
      } catch (err) {
        const e = err as Error & ApiErrorFields;
        const conflict = e.code === SessionErrorCode.SESSION_SAVE_CONFLICT;
        // Another save of this workout is still finishing: keep showing "Saving" and check once more shortly.
        if (conflict && attempt === 0) {
          clearConflictRetry();
          conflictRetryRef.current = setTimeout(() => {
            conflictRetryRef.current = null;
            const latest = workoutRef.current;
            if (latest?.finish && latest.clientSessionId === finished.clientSessionId) saveWorkoutRef.current?.(latest, 1);
          }, SAVE_CONFLICT_RETRY_MS);
          return;
        }
        const retryable = isRetryableError(e);
        autoRetryRef.current = retryable;
        setCanRetry(retryable);
        setSaveStatus('error');
        setSaveError(
          conflict
            ? "Still saving, one moment. We'll check again when the app reopens, or tap Try again."
            : retryable
              ? "Couldn't reach FitOps. Your workout is kept on this phone; we'll try again when the app reopens."
              : formatApiError(e, "Couldn't save the workout."),
        );
        haptic.error();
      } finally {
        busyRef.current = false;
      }
    },
    [logSessionAsync, replace, clearConflictRetry],
  );
  useEffect(() => {
    saveWorkoutRef.current = saveWorkout;
  }, [saveWorkout]);
  useEffect(() => clearConflictRetry, [clearConflictRetry]);

  const finish = useCallback(
    async (endedAt?: string) => {
      const snapshot = workoutRef.current;
      if (!snapshot || snapshot.finish || busyRef.current) return;
      // Held through the HealthKit wait: the screen locks editing and Discard, and a second tap does nothing.
      busyRef.current = true;
      setSaveStatus('finishing');
      setSaveError(null);
      const end = endedAt ?? new Date().toISOString();
      const metrics = await readHealthMetrics(snapshot.startedAt, end);
      busyRef.current = false;

      // Apply the end to the workout as it is now, not the snapshot; if it went away meanwhile, leave it gone.
      const current = workoutRef.current;
      if (!current || current.clientSessionId !== snapshot.clientSessionId) {
        setSaveStatus('idle');
        return;
      }
      const finishState: FinishState = { endedAt: end, ...metrics };
      const finished = activeWorkoutReducer(current, { type: 'finish', finish: finishState });
      replace(finished);
      autoRetryRef.current = true;
      setCanRetry(true);
      await saveWorkout(finished);
    },
    [replace, saveWorkout],
  );

  const discard = useCallback(() => {
    if (busyRef.current) return;
    clearConflictRetry();
    replace(null);
    setSaveStatus('idle');
    setSaveError(null);
    setCanRetry(true);
  }, [replace, clearConflictRetry]);

  // A workout left open for hours is almost always forgotten. Never drop logged sets without asking.
  const checkStale = useCallback(
    (current: ActiveWorkout) => {
      if (current.finish || stalePromptOpenRef.current) return;
      const now = Date.now();
      const idleHours = (now - new Date(current.updatedAt).getTime()) / MS_PER_HOUR;
      const ageHours = (now - new Date(current.startedAt).getTime()) / MS_PER_HOUR;
      if (idleHours < STALE_WORKOUT_HOURS && ageHours < STALE_WORKOUT_MAX_HOURS) return;

      const sets = doneSetCount(current);
      const endedAt = lastCompletedAt(current);
      if (sets === 0 || !endedAt) {
        discard();
        return;
      }
      stalePromptOpenRef.current = true;
      Alert.alert(
        'Save the workout from earlier?',
        `You logged ${sets} ${sets === 1 ? 'set' : 'sets'} in ${workoutTitle(current)}. It will be saved as ending at your last set.`,
        [
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              stalePromptOpenRef.current = false;
              discard();
            },
          },
          {
            text: 'Save',
            onPress: () => {
              stalePromptOpenRef.current = false;
              openActiveWorkout();
              finish(endedAt);
            },
          },
        ],
        { cancelable: false },
      );
    },
    [discard, finish],
  );

  // Restore for whoever is signed in. Each user has their own stored workout.
  useEffect(() => {
    replaceForRestore(null);
    setRestoredFor(null);
    setCompleted(null);
    setSaveStatus('idle');
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(storageKey(userId))
      .then((raw) => {
        if (cancelled) return;
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        const stored = migrateStoredWorkout(parsed, userId);
        if (parsed && !stored) AsyncStorage.removeItem(storageKey(userId)).catch(() => {});
        const restored = stored && withExpiredRestCleared(stored, Date.now());
        replaceForRestore(restored);
        setRestoredFor(userId);
        if (restored?.finish) saveWorkout(restored);
        else if (restored) checkStale(restored);
      })
      .catch(() => {
        if (!cancelled) setRestoredFor(userId);
      });
    return () => {
      cancelled = true;
    };

    // Sets state without writing it back to storage (it came from there, or the user changed).
    function replaceForRestore(next: ActiveWorkout | null) {
      workoutRef.current = next;
      rootDispatch({ type: 'replace', workout: next });
    }
    // Only re-run for a different user; the callbacks read the latest state through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Debounced write after each change, once the stored copy has been read (so it is never overwritten by null).
  // It only touches storage and a ref, so it never causes a render.
  useEffect(() => {
    if (!userId || restoredFor !== userId) return;
    if (writeTimerRef.current) clearTimeout(writeTimerRef.current);
    writeTimerRef.current = setTimeout(() => writeNow(workout, userId), WRITE_DEBOUNCE_MS);
  }, [workout, userId, restoredFor, writeNow]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const current = workoutRef.current;
      if (!userId || restoredFor !== userId) return;
      if (state !== 'active') {
        if (writeTimerRef.current) writeNow(current, userId);
        return;
      }
      if (!current) return;
      if (current.finish) {
        if (autoRetryRef.current) saveWorkout(current);
        return;
      }
      checkStale(current);
      // Rest that ran out in the background already alerted through its notification.
      if (current.rest && restRemainingSeconds(current.rest, Date.now()) === 0) {
        rootDispatch({ type: 'edit', action: { type: 'expireRest' } });
      }
    });
    return () => sub.remove();
  }, [userId, restoredFor, writeNow, saveWorkout, checkStale]);

  const start = useCallback<ActiveWorkoutActions['start']>(
    (params) => {
      // Until the stored workout has been read, starting could overwrite it; a timed workout blocks it too.
      if (!userId || restoredFor !== userId || activeSession || workoutRef.current) return false;
      setCompleted(null);
      setSaveStatus('idle');
      setSaveError(null);
      setCanRetry(true);
      autoRetryRef.current = true;
      healthKitService.requestPermissions();
      requestAlertPermission().then(setAlertPermission);
      replace(createWorkout({ userId, ...params }));
      return true;
    },
    [userId, restoredFor, activeSession, replace],
  );

  const dispatch = useCallback((action: ActiveWorkoutAction) => rootDispatch({ type: 'edit', action }), []);
  const retrySave = useCallback(() => {
    if (workoutRef.current) saveWorkout(workoutRef.current);
  }, [saveWorkout]);
  const clearCompleted = useCallback(() => setCompleted(null), []);
  const resume = useCallback(() => {
    rootDispatch({ type: 'edit', action: { type: 'resume' } });
    setSaveStatus('idle');
    setSaveError(null);
    setCanRetry(true);
  }, []);

  const requestAlerts = useCallback(async () => {
    const next = await requestAlertPermission();
    setAlertPermission(next);
    return next;
  }, []);

  // Checked on sign-in and whenever the app comes back (the member may have changed it in Settings).
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const check = () =>
      getAlertPermission().then((p) => {
        if (active) setAlertPermission(p);
      });
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [userId]);

  // The rest alert follows `rest`: started, moved by ±15 s, or cleared (skip, untick, Finish, Discard, expiry),
  // and is re-applied when permission changes so turning alerts on mid-rest schedules it. Signing out clears it.
  const restEndsAt = workout?.rest?.endsAt ?? null;
  const currentKey = workout ? currentExerciseKey(workout) : null;
  const nextExerciseName = workout?.exercises.find((e) => e.key === currentKey)?.exercise.name ?? null;
  useEffect(() => {
    if (!userId) {
      syncRestAlert(null);
      return;
    }
    if (!isRestored) return;
    syncRestAlert(restEndsAt ? { endsAt: restEndsAt, nextExerciseName } : null);
  }, [userId, isRestored, restEndsAt, nextExerciseName, alertPermission]);

  // End of rest, wherever the member is in the app: a cue if it ends in front of them, then the rest clears.
  useEffect(() => {
    if (!restEndsAt) return;
    const endsAtMs = new Date(restEndsAt).getTime();
    let holdTimer: ReturnType<typeof setTimeout> | null = null;
    const endTimer = setTimeout(
      () => {
        const justEnded = Date.now() - endsAtMs < REST_JUST_ENDED_MS;
        if (justEnded && AppState.currentState === 'active') {
          haptic.success();
          AccessibilityInfo.announceForAccessibility('Rest over');
        }
        holdTimer = setTimeout(
          () => {
            if (workoutRef.current?.rest?.endsAt === restEndsAt) {
              rootDispatch({ type: 'edit', action: { type: 'expireRest' } });
            }
          },
          justEnded ? REST_OVER_HOLD_MS : 0,
        );
      },
      Math.max(0, endsAtMs - Date.now()),
    );
    return () => {
      clearTimeout(endTimer);
      if (holdTimer) clearTimeout(holdTimer);
    };
  }, [restEndsAt]);

  // A tap on the rest alert opens the workout, but only for a signed-in member whose workout is still running,
  // and only once the navigator exists (a cold start). The launch tap is cleared once it has been dealt with.
  useEffect(() => onRestTimerTap(() => setOpenRequested(true)), []);
  useEffect(() => {
    if (!openRequested || !navigatorReady || !isRestored) return;
    setOpenRequested(false);
    if (userId && workoutRef.current) openActiveWorkout();
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [openRequested, navigatorReady, isRestored, userId]);

  const title = workout ? workoutTitle(workout) : null;
  const isUnsaved = Boolean(workout?.finish);
  const isActive = workout !== null;
  const summary = useMemo<ActiveWorkoutSummary>(
    () => ({ isRestored, isActive, title, isUnsaved, alertPermission }),
    [isRestored, isActive, title, isUnsaved, alertPermission],
  );
  const actions = useMemo<ActiveWorkoutActions>(
    () => ({ start, dispatch, discard, finish, resume, retrySave, clearCompleted, requestAlerts }),
    [start, dispatch, discard, finish, resume, retrySave, clearCompleted, requestAlerts],
  );
  const state = useMemo<ActiveWorkoutState>(
    () => ({ workout, saveStatus, saveError, canRetry, completed }),
    [workout, saveStatus, saveError, canRetry, completed],
  );

  return (
    <SummaryContext.Provider value={summary}>
      <ActionsContext.Provider value={actions}>
        <StateContext.Provider value={state}>{children}</StateContext.Provider>
      </ActionsContext.Provider>
    </SummaryContext.Provider>
  );
}
