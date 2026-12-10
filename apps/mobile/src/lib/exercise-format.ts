import { OverloadKind } from '../constants/enums';
import { enumLabel } from './enum-label';
import { formatWeight, type WeightUnit } from './units';
import type { LibraryExercise, LoggedSet, WorkoutRoutine } from '../types';

const SECONDS_PER_MINUTE = 60;
/** How many muscles a routine summary names before it stops. */
const SUMMARY_MUSCLES = 3;

/**
 * "Side delts · Dumbbell": the muscle and equipment in sentence case. Common exercises name their detailed muscle
 * group; the rest the dataset's broad muscle.
 */
export function exerciseMeta(exercise: LibraryExercise): string {
  const muscle = exercise.muscleGroup ?? exercise.primaryMuscles[0];
  return [muscle && enumLabel(muscle), exercise.equipment && enumLabel(exercise.equipment)].filter(Boolean).join(' · ');
}

/** 45 → "45 s", 90 → "1:30", 0 → "No rest". */
export function formatRest(seconds: number): string {
  if (seconds === 0) return 'No rest';
  if (seconds < SECONDS_PER_MINUTE) return `${seconds} s`;
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/** 90 → "1 minute 30 seconds", for screen readers. */
export function spokenRest(seconds: number): string {
  if (seconds === 0) return 'no rest';
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  const parts = [];
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
  if (rest) parts.push(`${rest} ${rest === 1 ? 'second' : 'seconds'}`);
  return parts.join(' ');
}

/** A plain count or range: "10", "8-12", "8–12". */
const PLAIN_REPS = /^\d+(\s*[-–]\s*\d+)?$/;

/**
 * An AI plan's free-text reps with its unit: "8-12" → "8-12 reps", but "5 min", "30 sec" and "20 each side" already
 * say what they are, so they stay as they are.
 */
export function formatPlanReps(reps: string): { value: string; unit: string | null } {
  const value = reps.trim();
  return { value, unit: PLAIN_REPS.test(value) ? (value === '1' ? 'rep' : 'reps') : null };
}

/** "5 exercises · Chest, shoulders, triceps" */
export function routineSummary(routine: WorkoutRoutine): string {
  const count = routine.exercises.length;
  const muscles = [
    ...new Set(routine.exercises.map((e) => e.exercise?.primaryMuscles[0]).filter((m): m is string => Boolean(m))),
  ].slice(0, SUMMARY_MUSCLES);
  const countLabel = `${count} ${count === 1 ? 'exercise' : 'exercises'}`;
  if (muscles.length === 0) return countLabel;
  return `${countLabel} · ${enumLabel(muscles.join(', '))}`;
}

/**
 * "60 × 8", "× 12", "45 s": a logged set in the member's unit. With `withUnit`, "60 kg × 8" and "12 reps", for
 * places without a unit column.
 */
export function formatLoggedSet(set: LoggedSet | undefined, unit: WeightUnit, withUnit = false): string {
  if (!set) return '–';
  if (set.durationSeconds !== null) {
    return set.weightKg === null ? `${set.durationSeconds} s` : `${formatWeight(set.weightKg, unit)}${withUnit ? ` ${unit}` : ''} × ${set.durationSeconds} s`;
  }
  const reps = set.reps ?? '';
  if (set.weightKg === null) return withUnit ? `${reps} ${set.reps === 1 ? 'rep' : 'reps'}` : `× ${reps}`;
  return `${formatWeight(set.weightKg, unit)}${withUnit ? ` ${unit}` : ''} × ${reps}`;
}

/** Weight × reps summed, in kg. Timed and body-weight sets add nothing. */
export function volumeKg(sets: { reps: number | null; weightKg: number | null }[]): number {
  return sets.reduce((sum, s) => sum + (s.weightKg && s.reps ? s.weightKg * s.reps : 0), 0);
}

/** Exercise count, set count and volume across a session's logged sets. */
export function loggedTotals(exercises: { sets: LoggedSet[] }[]): { exercises: number; sets: number; volumeKg: number } {
  const sets = exercises.flatMap((e) => e.sets);
  return { exercises: exercises.length, sets: sets.length, volumeKg: volumeKg(sets) };
}

/**
 * What improved, in the member's unit: "New best: 62.5 kg", "+40 kg volume", "+2 reps", "+15 s". Used by the
 * celebration, the summary and history. Null when there's nothing to say (no kind or values).
 */
export function formatOverloadGain(
  progress: { kind: OverloadKind | null; previousValue: number | null; currentValue: number | null },
  unit: WeightUnit,
): string | null {
  const { kind, previousValue, currentValue } = progress;
  if (kind === null || previousValue === null || currentValue === null) return null;
  const gain = currentValue - previousValue;
  switch (kind) {
    case OverloadKind.WEIGHT:
      return `New best: ${formatWeight(currentValue, unit)} ${unit}`;
    case OverloadKind.VOLUME:
      return `+${formatWeight(gain, unit)} ${unit} volume`;
    case OverloadKind.REPS:
      return `+${Math.round(gain)} ${Math.round(gain) === 1 ? 'rep' : 'reps'}`;
    case OverloadKind.DURATION:
      return `+${Math.round(gain)} s`;
  }
}
