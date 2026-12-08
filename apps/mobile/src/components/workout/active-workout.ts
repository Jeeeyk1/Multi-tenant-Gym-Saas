import { ROUTINE_LIMITS } from '../../constants/routine-limits';
import { DEFAULT_SET_COUNT, STRENGTH_WORKOUT_TYPE, WORKOUT_LIMITS } from '../../constants/workout-limits';
import { randomUuidV4 } from '../../lib/client-id';
import { roundKg } from '../../lib/units';
import { volumeKg } from '../../lib/exercise-format';
import { compareWithLastTime, type ComparableSet, type OverloadComparison } from '../../lib/progressive-overload';
import { OverloadResult } from '../../constants/enums';
import type { LastSets, LibraryExercise, LogWorkoutSessionInput, LoggedSet } from '../../types';

/** Bump when the stored shape changes; a stored workout with another version is discarded. */
export const ACTIVE_WORKOUT_VERSION = 1;

export type SetMode = 'reps' | 'time';

export interface ActiveSet {
  key: string;
  reps: number | null;
  durationSeconds: number | null;
  /** Always kg, kept to the 2 decimals the API stores. */
  weightKg: number | null;
  done: boolean;
  completedAt: string | null;
}

/** What an AI plan suggested for each set, used as the pre-fill when there is no history. */
export interface PlanHint {
  reps: number | null;
  durationSeconds: number | null;
}

export interface ActiveExercise {
  key: string;
  exercise: LibraryExercise;
  restSeconds: number;
  targetSets: number | null;
  mode: SetMode;
  usesWeight: boolean;
  planHint: PlanHint | null;
  sets: ActiveSet[];
}

export type WorkoutSource =
  | { type: 'routine'; routineId: string | null; name: string }
  | { type: 'ai'; day: string; focus: string }
  | { type: 'empty' };

/** Rest after a ticked set. An absolute end time, so it survives the app being closed. */
export interface RestState {
  exerciseKey: string;
  /** The set whose tick started it; un-ticking that set cancels the rest. */
  setKey: string;
  endsAt: string;
  /** The full length including adjustments, for the countdown ring. */
  totalSeconds: number;
}

/** Filled in when the member finishes; kept until the save succeeds so it can be retried, even after a restart. */
export interface FinishState {
  endedAt: string;
  caloriesBurned: number | null;
  avgHeartRate: number | null;
}

export interface ActiveWorkout {
  version: typeof ACTIVE_WORKOUT_VERSION;
  userId: string;
  /** Sent with every save attempt so a retry can't create a second session. */
  clientSessionId: string;
  source: WorkoutSource;
  startedAt: string;
  updatedAt: string;
  exercises: ActiveExercise[];
  /** AI plan exercises that matched nothing in the library. */
  unmatchedNames: string[];
  rest: RestState | null;
  finish: FinishState | null;
  /** Library exercises that already got the "beat last time" celebration in this workout, so it shows once. */
  celebratedExerciseIds: string[];
}

/** An exercise to start the workout with. */
export interface StartExercise {
  exercise: LibraryExercise;
  restSeconds?: number;
  targetSets?: number | null;
  mode?: SetMode;
  planHint?: PlanHint | null;
}

let lastKey = 0;
function nextKey(prefix: string): string {
  lastKey += 1;
  return `${prefix}-${Date.now().toString(36)}-${lastKey}`;
}

function emptySet(): ActiveSet {
  return { key: nextKey('set'), reps: null, durationSeconds: null, weightKg: null, done: false, completedAt: null };
}

/** Body-weight moves start without a weight column; the member can add one. */
function usesWeightByDefault(exercise: LibraryExercise): boolean {
  return exercise.equipment !== null && exercise.equipment !== 'body only';
}

function toActiveExercise(start: StartExercise): ActiveExercise {
  const count = Math.min(start.targetSets ?? DEFAULT_SET_COUNT, WORKOUT_LIMITS.maxSetsPerExercise);
  return {
    key: nextKey('exercise'),
    exercise: start.exercise,
    restSeconds: start.restSeconds ?? ROUTINE_LIMITS.defaultRestSeconds,
    targetSets: start.targetSets ?? null,
    mode: start.mode ?? 'reps',
    usesWeight: usesWeightByDefault(start.exercise),
    planHint: start.planHint ?? null,
    sets: Array.from({ length: Math.max(1, count) }, emptySet),
  };
}

export function createWorkout(params: {
  userId: string;
  source: WorkoutSource;
  exercises: StartExercise[];
  unmatchedNames?: string[];
}): ActiveWorkout {
  const now = new Date().toISOString();
  return {
    version: ACTIVE_WORKOUT_VERSION,
    userId: params.userId,
    clientSessionId: randomUuidV4(),
    source: params.source,
    startedAt: now,
    updatedAt: now,
    exercises: params.exercises.slice(0, WORKOUT_LIMITS.maxExercises).map(toActiveExercise),
    unmatchedNames: params.unmatchedNames ?? [],
    rest: null,
    finish: null,
    celebratedExerciseIds: [],
  };
}

export type SetPatch = Partial<Pick<ActiveSet, 'reps' | 'durationSeconds' | 'weightKg'>>;

export type ActiveWorkoutAction =
  | { type: 'addExercises'; exercises: LibraryExercise[] }
  | { type: 'removeExercise'; exerciseKey: string }
  | { type: 'moveExercise'; from: number; to: number }
  | { type: 'setMode'; exerciseKey: string; mode: SetMode }
  /** Hiding the weight clears it from unfinished sets; finished sets keep theirs unless `clearFinished`. */
  | { type: 'setUsesWeight'; exerciseKey: string; usesWeight: boolean; clearFinished?: boolean }
  | { type: 'addSet'; exerciseKey: string }
  | { type: 'removeSet'; exerciseKey: string; setKey: string }
  | { type: 'updateSet'; exerciseKey: string; setKey: string; patch: SetPatch }
  /** `fill` holds the pre-filled values accepted with the tap; typed values win over them. */
  | { type: 'completeSet'; exerciseKey: string; setKey: string; fill: SetPatch }
  | { type: 'uncompleteSet'; exerciseKey: string; setKey: string }
  | { type: 'dismissUnmatched' }
  | { type: 'setRestSeconds'; exerciseKey: string; restSeconds: number }
  /** −15 / +15 on the rest bar. Taking it to zero ends the rest. */
  | { type: 'adjustRest'; deltaSeconds: number }
  /** The member skipped the rest. Counts as activity. */
  | { type: 'skipRest' }
  /** The countdown ran out on its own. Not activity, so it doesn't hold off the stale-workout check. */
  | { type: 'expireRest' }
  | { type: 'markCelebrated'; exerciseId: string }
  | { type: 'finish'; finish: FinishState }
  | { type: 'resume' }
  /** The saved workout it came from was deleted; save the session without linking it. */
  | { type: 'detachRoutine' };

function updateExercise(
  workout: ActiveWorkout,
  exerciseKey: string,
  update: (exercise: ActiveExercise) => ActiveExercise,
): ActiveExercise[] {
  return workout.exercises.map((e) => (e.key === exerciseKey ? update(e) : e));
}

function updateSet(exercise: ActiveExercise, setKey: string, update: (set: ActiveSet) => ActiveSet): ActiveExercise {
  return { ...exercise, sets: exercise.sets.map((s) => (s.key === setKey ? update(s) : s)) };
}

function applyAction(workout: ActiveWorkout, action: ActiveWorkoutAction, at: string): ActiveWorkout {
  switch (action.type) {
    case 'addExercises': {
      const room = WORKOUT_LIMITS.maxExercises - workout.exercises.length;
      const added = action.exercises.slice(0, room).map((exercise) => toActiveExercise({ exercise }));
      return { ...workout, exercises: [...workout.exercises, ...added] };
    }
    case 'removeExercise':
      return {
        ...workout,
        exercises: workout.exercises.filter((e) => e.key !== action.exerciseKey),
        rest: workout.rest?.exerciseKey === action.exerciseKey ? null : workout.rest,
      };
    case 'moveExercise': {
      const exercises = [...workout.exercises];
      const [moved] = exercises.splice(action.from, 1);
      exercises.splice(action.to, 0, moved);
      return { ...workout, exercises };
    }
    case 'setMode':
      // Only unfinished sets switch; a finished set keeps the value it was logged with (see setAmount).
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) => ({
          ...e,
          mode: action.mode,
          sets: e.sets.map((s) => (s.done ? s : { ...s, reps: null, durationSeconds: null })),
        })),
      };
    case 'setUsesWeight':
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) => ({
          ...e,
          usesWeight: action.usesWeight,
          sets: action.usesWeight
            ? e.sets
            : e.sets.map((s) => (s.done && !action.clearFinished ? s : { ...s, weightKg: null })),
        })),
      };
    case 'addSet':
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) =>
          e.sets.length >= WORKOUT_LIMITS.maxSetsPerExercise ? e : { ...e, sets: [...e.sets, emptySet()] },
        ),
      };
    case 'removeSet':
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) => ({
          ...e,
          sets: e.sets.filter((s) => s.key !== action.setKey),
        })),
        rest: workout.rest?.setKey === action.setKey ? null : workout.rest,
      };
    case 'updateSet':
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) =>
          updateSet(e, action.setKey, (s) => ({ ...s, ...action.patch })),
        ),
      };
    case 'completeSet': {
      const exercise = workout.exercises.find((e) => e.key === action.exerciseKey);
      return {
        ...workout,
        // Each tick restarts rest, for this exercise's rest time. An exercise with no rest clears it.
        rest: exercise ? startRest(exercise, action.setKey, at) : workout.rest,
        exercises: updateExercise(workout, action.exerciseKey, (e) =>
          updateSet(e, action.setKey, (s) => ({
            ...s,
            reps: s.reps ?? action.fill.reps ?? null,
            durationSeconds: s.durationSeconds ?? action.fill.durationSeconds ?? null,
            weightKg: s.weightKg ?? action.fill.weightKg ?? null,
            done: true,
            completedAt: at,
          })),
        ),
      };
    }
    case 'uncompleteSet':
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) =>
          updateSet(e, action.setKey, (s) => ({ ...s, done: false, completedAt: null })),
        ),
        rest: workout.rest?.setKey === action.setKey ? null : workout.rest,
      };
    case 'setRestSeconds':
      // Applies from the next rest; a rest already counting down keeps its end.
      return {
        ...workout,
        exercises: updateExercise(workout, action.exerciseKey, (e) => ({ ...e, restSeconds: action.restSeconds })),
      };
    case 'adjustRest': {
      if (!workout.rest) return workout;
      const endsAt = new Date(workout.rest.endsAt).getTime() + action.deltaSeconds * MS_PER_SECOND;
      if (endsAt <= new Date(at).getTime()) return { ...workout, rest: null };
      return {
        ...workout,
        rest: {
          ...workout.rest,
          endsAt: new Date(endsAt).toISOString(),
          totalSeconds: Math.max(1, workout.rest.totalSeconds + action.deltaSeconds),
        },
      };
    }
    case 'skipRest':
    case 'expireRest':
      return { ...workout, rest: null };
    case 'markCelebrated':
      return workout.celebratedExerciseIds.includes(action.exerciseId)
        ? workout
        : { ...workout, celebratedExerciseIds: [...workout.celebratedExerciseIds, action.exerciseId] };
    case 'dismissUnmatched':
      return { ...workout, unmatchedNames: [] };
    case 'finish':
      return { ...workout, finish: action.finish, rest: null };
    case 'resume':
      return { ...workout, finish: null };
    case 'detachRoutine':
      return workout.source.type === 'routine'
        ? { ...workout, source: { ...workout.source, routineId: null } }
        : workout;
  }
}

/**
 * Every change also marks the workout as touched, which is what the stale-workout check looks at. A rest running
 * out on its own isn't the member doing anything, so it doesn't count; skipping it does.
 */
export function activeWorkoutReducer(workout: ActiveWorkout, action: ActiveWorkoutAction): ActiveWorkout {
  const at = new Date().toISOString();
  const next = applyAction(workout, action, at);
  return action.type === 'expireRest' ? next : { ...next, updatedAt: at };
}

const MS_PER_SECOND = 1000;

function startRest(exercise: ActiveExercise, setKey: string, at: string): RestState | null {
  if (exercise.restSeconds <= 0) return null;
  return {
    exerciseKey: exercise.key,
    setKey,
    endsAt: new Date(new Date(at).getTime() + exercise.restSeconds * MS_PER_SECOND).toISOString(),
    totalSeconds: exercise.restSeconds,
  };
}

/** Whole seconds of rest left, never below zero. */
export function restRemainingSeconds(rest: RestState, nowMs: number): number {
  return Math.max(0, Math.ceil((new Date(rest.endsAt).getTime() - nowMs) / MS_PER_SECOND));
}

/** A rest that ended while the app was closed is over; its notification has already gone off. */
export function withExpiredRestCleared(workout: ActiveWorkout, nowMs: number): ActiveWorkout {
  return workout.rest && restRemainingSeconds(workout.rest, nowMs) === 0 ? { ...workout, rest: null } : workout;
}

export function workoutTitle(workout: ActiveWorkout): string {
  switch (workout.source.type) {
    case 'routine':
      return workout.source.name;
    case 'ai':
      return workout.source.focus;
    case 'empty':
      return 'Workout';
  }
}

export function doneSetCount(workout: ActiveWorkout): number {
  return workout.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
}

export function openSetCount(workout: ActiveWorkout): number {
  return workout.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
}

/** When the last set was ticked; a forgotten workout is saved as ending then. */
export function lastCompletedAt(workout: ActiveWorkout): string | null {
  const times = workout.exercises.flatMap((e) => e.sets.flatMap((s) => (s.completedAt ? [s.completedAt] : [])));
  return times.length ? times.reduce((a, b) => (a > b ? a : b)) : null;
}

/** The first exercise with a set still to do: the one the screen highlights and shows the muscle map for. */
export function currentExerciseKey(workout: ActiveWorkout): string | null {
  return workout.exercises.find((e) => e.sets.some((s) => !s.done))?.key ?? null;
}

/**
 * The values a set shows greyed out and saves if ticked untouched: the previous set in this workout, else the
 * same set (or the last one) from last time, else the AI plan's suggestion.
 */
export function ghostValues(exercise: ActiveExercise, setIndex: number, lastTime: LastSets | undefined): SetPatch {
  // A typed 0 isn't a loggable amount (ticking it is refused), so it's never offered as the next set's value.
  const hasAmount = (value: number | null) => value !== null && value > 0;
  const previous = exercise.sets
    .slice(0, setIndex)
    .reverse()
    .find((s) => s.done || hasAmount(s.reps) || hasAmount(s.durationSeconds));
  const history: LoggedSet | undefined = lastTime?.sets[setIndex] ?? lastTime?.sets[lastTime.sets.length - 1];
  const source = previous ?? history;
  return {
    reps: source?.reps ?? exercise.planHint?.reps ?? null,
    durationSeconds: source?.durationSeconds ?? exercise.planHint?.durationSeconds ?? null,
    weightKg: exercise.usesWeight ? (source?.weightKg ?? null) : null,
  };
}

/** Exercises with a timed set last time are timed again. */
export function modeFromHistory(lastTime: LastSets | undefined): SetMode | null {
  if (!lastTime?.sets.length) return null;
  return lastTime.sets.some((s) => s.durationSeconds !== null) ? 'time' : 'reps';
}

/** "12" → 12 reps, "8-12" → 8 reps, "30 sec" → 30 s, "1 min" → 60 s. Unknown formats give no hint. */
export function planHintFromReps(reps: string | null): { mode: SetMode; hint: PlanHint | null } {
  if (!reps) return { mode: 'reps', hint: null };
  const value = parseInt(reps, 10);
  const number = Number.isFinite(value) && value > 0 ? value : null;
  if (/\d\s*(m|mins?|minutes?)\b/i.test(reps)) {
    return { mode: 'time', hint: { reps: null, durationSeconds: number ? number * 60 : null } };
  }
  if (/\d\s*(s|secs?|seconds?)\b/i.test(reps)) return { mode: 'time', hint: { reps: null, durationSeconds: number } };
  return { mode: 'reps', hint: { reps: number, durationSeconds: null } };
}

/** How many finished sets have a weight; hiding the weight column asks before clearing them. */
export function finishedWeightCount(exercise: ActiveExercise): number {
  return exercise.sets.filter((s) => s.done && s.weightKg !== null).length;
}

/**
 * What a set logged: reps or a duration, never both. The exercise's current mode wins when a set has both; a
 * finished set from before a mode switch keeps the field it was logged with. A 0 logs nothing (the API takes 1 or
 * more); a ticked set left with no amount when its edit ends is un-ticked (see the active workout screen).
 */
export function setAmount(
  set: Pick<ActiveSet, 'reps' | 'durationSeconds'>,
  mode: SetMode,
): { reps: number } | { durationSeconds: number } | null {
  const reps = set.reps ? { reps: set.reps } : null;
  const duration = set.durationSeconds ? { durationSeconds: set.durationSeconds } : null;
  return mode === 'time' ? (duration ?? reps) : (reps ?? duration);
}

/** The mode a set row shows: its own for a finished set, the exercise's for one still to do. */
export function setRowMode(set: ActiveSet, exerciseMode: SetMode): SetMode {
  if (!set.done) return exerciseMode;
  const amount = setAmount(set, exerciseMode);
  return amount && 'durationSeconds' in amount ? 'time' : 'reps';
}

/** The sets that get saved: finished, with an amount, weight rounded as sent. The summary counts exactly these. */
function savedSets(exercise: ActiveExercise) {
  return exercise.sets
    .filter((s) => s.done)
    .slice(0, WORKOUT_LIMITS.maxSetsPerExercise)
    .flatMap((s) => {
      const amount = setAmount(s, exercise.mode);
      return amount ? [{ amount, weightKg: s.weightKg === null ? null : roundKg(s.weightKg) }] : [];
    });
}

const MS_PER_MINUTE = 60_000;

/**
 * The session to save: only ticked sets, exercises with none left out, each set either reps or a duration, weight
 * rounded to the 2 decimals the API takes, and duration within the API's 1–480 minutes.
 */
type SessionExerciseInput = NonNullable<LogWorkoutSessionInput['exercises']>[number];

/**
 * The exercises exactly as they are sent: ticked sets only, each reps or a duration, weight rounded to the 2
 * decimals the API takes, the per-exercise and per-session caps, and exercises with nothing ticked left out.
 * The celebration compares these same numbers (see comparableSets).
 */
function sessionExercises(workout: ActiveWorkout): SessionExerciseInput[] {
  return workout.exercises
    .map((e) => ({
      exerciseId: e.exercise.id,
      sets: savedSets(e).map(({ amount, weightKg }) => ({
        ...amount,
        ...(weightKg !== null ? { weightKg } : {}),
      })),
    }))
    .filter((e) => e.sets.length > 0)
    .slice(0, WORKOUT_LIMITS.maxExercises);
}

export function toSessionInput(workout: ActiveWorkout, finish: FinishState): LogWorkoutSessionInput {
  const minutes = Math.round((new Date(finish.endedAt).getTime() - new Date(workout.startedAt).getTime()) / MS_PER_MINUTE);
  const exercises = sessionExercises(workout);

  return {
    workoutType: STRENGTH_WORKOUT_TYPE,
    startedAt: workout.startedAt,
    endedAt: finish.endedAt,
    durationMinutes: Math.min(WORKOUT_LIMITS.maxDurationMinutes, Math.max(1, minutes)),
    caloriesBurned: finish.caloriesBurned ?? undefined,
    avgHeartRate: finish.avgHeartRate ?? undefined,
    routineId: workout.source.type === 'routine' ? (workout.source.routineId ?? undefined) : undefined,
    clientSessionId: workout.clientSessionId,
    exercises,
  };
}

/** Totals for the summary screen, in kg. Counts exactly what toSessionInput saves. */
export function workoutTotals(workout: ActiveWorkout) {
  const saved = workout.exercises
    .map((e) => savedSets(e))
    .filter((sets) => sets.length > 0)
    .slice(0, WORKOUT_LIMITS.maxExercises);
  const sets = saved.flat();
  const volume = volumeKg(sets.map(({ amount, weightKg }) => ({ reps: 'reps' in amount ? amount.reps : null, weightKg })));
  return { exercises: saved.length, sets: sets.length, volumeKg: volume };
}

/**
 * The sets an exercise would be saved with, across every entry of it in the workout: the API compares an exercise
 * done twice in one session as one.
 */
export function comparableSets(workout: ActiveWorkout, exerciseId: string): ComparableSet[] {
  return sessionExercises(workout)
    .filter((e) => e.exerciseId === exerciseId)
    .flatMap((e) => e.sets)
    .map((s) => ({ reps: s.reps ?? null, durationSeconds: s.durationSeconds ?? null, weightKg: s.weightKg ?? null }));
}

/**
 * The comparison to celebrate when this exercise now beats last time and hasn't been celebrated in this workout;
 * otherwise null (BASELINE never celebrates). Uses the mobile mirror of the API rule.
 */
export function celebrationFor(
  workout: ActiveWorkout,
  exerciseId: string,
  lastTime: LastSets | undefined,
): OverloadComparison | null {
  if (!lastTime || workout.celebratedExerciseIds.includes(exerciseId)) return null;
  const comparison = compareWithLastTime(comparableSets(workout, exerciseId), lastTime.sets);
  return comparison.result === OverloadResult.IMPROVED ? comparison : null;
}

/**
 * A stored workout as the app can use it, or null if it isn't one (another version or user, or corrupt). The one
 * place stored workouts are read: fields added after a workout was stored get their defaults here, so in-progress
 * workouts survive app updates without a version bump.
 */
export function migrateStoredWorkout(value: unknown, userId: string): ActiveWorkout | null {
  const w = value as Partial<ActiveWorkout> | null;
  if (!w || typeof w !== 'object' || w.version !== ACTIVE_WORKOUT_VERSION || w.userId !== userId) return null;
  if (!Array.isArray(w.exercises) || typeof w.startedAt !== 'string' || typeof w.clientSessionId !== 'string') return null;
  return {
    ...(w as ActiveWorkout),
    unmatchedNames: w.unmatchedNames ?? [],
    rest: w.rest ?? null,
    finish: w.finish ?? null,
    // Added with the progressive-overload celebration.
    celebratedExerciseIds: w.celebratedExerciseIds ?? [],
  };
}
