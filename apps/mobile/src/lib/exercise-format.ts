import { enumLabel } from './enum-label';
import type { LibraryExercise, WorkoutRoutine } from '../types';

const SECONDS_PER_MINUTE = 60;
/** How many muscles a routine summary names before it stops. */
const SUMMARY_MUSCLES = 3;

/** "Chest · Barbell" — the dataset's lowercase muscle and equipment in sentence case. */
export function exerciseMeta(exercise: LibraryExercise): string {
  const muscle = exercise.primaryMuscles[0];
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
