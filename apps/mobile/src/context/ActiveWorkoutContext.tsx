import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useAuth } from './AuthContext';
import { useLogWorkoutSession } from '../hooks/workouts';
import { healthKitService } from '../services/healthkit.service';
import type { ApiErrorFields } from '../services/api';
import { RoutineErrorCode } from '../constants/enums';
import { STALE_WORKOUT_HOURS, STALE_WORKOUT_MAX_HOURS } from '../constants/workout-limits';
import { formatApiError } from '../lib/format-error';
import { haptic } from '../lib/haptics';
import {
  ACTIVE_WORKOUT_VERSION,
  activeWorkoutReducer,
  createWorkout,
  doneSetCount,
  lastCompletedAt,
  toSessionInput,
  workoutTitle,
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
}

export type SaveStatus = 'idle' | 'saving' | 'error';

interface ActiveWorkoutContextValue {
  workout: ActiveWorkout | null;
  /** False until the stored workout (if any) has been read, so screens don't flash "no workout". */
  isRestored: boolean;
  start: (params: { source: WorkoutSource; exercises: StartExercise[]; unmatchedNames?: string[] }) => void;
  dispatch: (action: ActiveWorkoutAction) => void;
  discard: () => void;
  /** Ends the workout now (or at `endedAt`), reads HealthKit, and saves. */
  finish: (endedAt?: string) => Promise<void>;
  /** Back to logging after a failed save. */
  resume: () => void;
  retrySave: () => void;
  saveStatus: SaveStatus;
  saveError: string | null;
  completed: CompletedWorkout | null;
  clearCompleted: () => void;
}

const ActiveWorkoutContext = createContext<ActiveWorkoutContextValue | null>(null);

export function useActiveWorkout() {
  const ctx = useContext(ActiveWorkoutContext);
  if (!ctx) throw new Error('useActiveWorkout must be used within ActiveWorkoutProvider');
  return ctx;
}

type RootAction = { type: 'replace'; workout: ActiveWorkout | null } | { type: 'edit'; action: ActiveWorkoutAction };

function rootReducer(workout: ActiveWorkout | null, root: RootAction): ActiveWorkout | null {
  if (root.type === 'replace') return root.workout;
  return workout ? activeWorkoutReducer(workout, root.action) : null;
}

function isStoredWorkout(value: unknown, userId: string): value is ActiveWorkout {
  const w = value as Partial<ActiveWorkout> | null;
  return Boolean(w && w.version === ACTIVE_WORKOUT_VERSION && w.userId === userId && Array.isArray(w.exercises));
}

async function readHealthMetrics(startedAt: string, endedAt: string) {
  const none = { caloriesBurned: null, avgHeartRate: null };
  if (!healthKitService.isAvailable()) return none;
  const timeout = new Promise<typeof none>((resolve) => setTimeout(() => resolve(none), HEALTH_READ_TIMEOUT_MS));
  return Promise.race([healthKitService.readSessionMetrics(startedAt, endedAt), timeout]);
}

/** Offline and server errors are worth retrying; a 4xx means the request itself is wrong. */
function isRetryable(err: ApiErrorFields) {
  return err.statusCode === undefined || err.statusCode >= 500;
}

/**
 * The set-by-set workout in progress (the timer-only flow stays in WorkoutContext). It is kept on the phone, per
 * user, so it survives the app being closed, and a finished workout stays there until the save succeeds.
 */
export function ActiveWorkoutProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const logSession = useLogWorkoutSession();
  const { mutateAsync: logSessionAsync } = logSession;

  const [workout, rootDispatch] = useReducer(rootReducer, null);
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<CompletedWorkout | null>(null);

  const workoutRef = useRef(workout);
  const savingRef = useRef(false);
  const stalePromptOpenRef = useRef(false);
  const writeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    workoutRef.current = workout;
  }, [workout]);

  const writeNow = useCallback((next: ActiveWorkout | null, forUser: string) => {
    if (writeTimerRef.current) clearTimeout(writeTimerRef.current);
    writeTimerRef.current = null;
    const key = storageKey(forUser);
    (next ? AsyncStorage.setItem(key, JSON.stringify(next)) : AsyncStorage.removeItem(key)).catch(() => {});
  }, []);

  const replace = useCallback(
    (next: ActiveWorkout | null) => {
      rootDispatch({ type: 'replace', workout: next });
      if (userId) writeNow(next, userId);
    },
    [userId, writeNow],
  );

  const saveWorkout = useCallback(
    async (finished: ActiveWorkout) => {
      if (!finished.finish || savingRef.current) return;
      savingRef.current = true;
      setSaveStatus('saving');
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
        });
        replace(null);
        setSaveStatus('idle');
        haptic.success();
      } catch (err) {
        const e = err as Error & ApiErrorFields;
        setSaveStatus('error');
        setSaveError(
          isRetryable(e)
            ? "Couldn't reach FitOps. Your workout is kept on this phone; we'll try again when the app reopens."
            : formatApiError(e, "Couldn't save the workout."),
        );
        haptic.error();
      } finally {
        savingRef.current = false;
      }
    },
    [logSessionAsync, replace],
  );

  const finish = useCallback(
    async (endedAt?: string) => {
      const current = workoutRef.current;
      if (!current || savingRef.current) return;
      // Held through the HealthKit read too, so a double tap on Finish can't start two saves.
      savingRef.current = true;
      setSaveStatus('saving');
      const end = endedAt ?? new Date().toISOString();
      const metrics = await readHealthMetrics(current.startedAt, end);
      savingRef.current = false;
      const finishState: FinishState = { endedAt: end, ...metrics };
      const finished = activeWorkoutReducer(current, { type: 'finish', finish: finishState });
      replace(finished);
      await saveWorkout(finished);
    },
    [replace, saveWorkout],
  );

  const discard = useCallback(() => {
    replace(null);
    setSaveStatus('idle');
    setSaveError(null);
  }, [replace]);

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
              router.push('/(member)/active-workout');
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
    rootDispatch({ type: 'replace', workout: null });
    setRestoredFor(null);
    setCompleted(null);
    setSaveStatus('idle');
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(storageKey(userId))
      .then((raw) => {
        if (cancelled) return;
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        if (parsed && !isStoredWorkout(parsed, userId)) AsyncStorage.removeItem(storageKey(userId)).catch(() => {});
        const restored = isStoredWorkout(parsed, userId) ? parsed : null;
        rootDispatch({ type: 'replace', workout: restored });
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
    // Only re-run for a different user; the callbacks read the latest state through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Debounced write after every change, once the stored copy has been read (so it is never overwritten by null).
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
      if (current.finish) saveWorkout(current);
      else checkStale(current);
    });
    return () => sub.remove();
  }, [userId, restoredFor, writeNow, saveWorkout, checkStale]);

  const start = useCallback<ActiveWorkoutContextValue['start']>(
    (params) => {
      // Until the stored workout has been read, starting could overwrite it.
      if (!userId || restoredFor !== userId) return;
      setCompleted(null);
      setSaveStatus('idle');
      setSaveError(null);
      healthKitService.requestPermissions();
      replace(createWorkout({ userId, ...params }));
    },
    [userId, restoredFor, replace],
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
  }, []);

  const value = useMemo<ActiveWorkoutContextValue>(
    () => ({
      workout,
      isRestored: restoredFor !== null && restoredFor === userId,
      start,
      dispatch,
      discard,
      finish,
      resume,
      retrySave,
      saveStatus,
      saveError,
      completed,
      clearCompleted,
    }),
    [workout, restoredFor, userId, start, dispatch, discard, finish, resume, retrySave, saveStatus, saveError, completed, clearCompleted],
  );

  return <ActiveWorkoutContext.Provider value={value}>{children}</ActiveWorkoutContext.Provider>;
}
