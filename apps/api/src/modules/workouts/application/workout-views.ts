import { ValidationError } from '../../../common/errors';
import type { OverloadKind, OverloadResult } from '../../../common/enums';
import type { LibraryExerciseView } from '../../exercise-library/application/library-exercise.view';
import type { ResultRow, RoutineRow, SetRow } from '../infrastructure/persistence/workouts.repository';

export interface SetView {
  setNumber: number;
  reps: number | null;
  durationSeconds: number | null;
  weightKg: number | null;
}

export function toSetView(set: SetRow): SetView {
  return {
    setNumber: set.setNumber,
    reps: set.reps,
    durationSeconds: set.durationSeconds,
    weightKg: set.weightKg === null ? null : Number(set.weightKg),
  };
}

/** How an exercise compared with the member's previous session of it (see domain/progressive-overload.ts). */
export interface ProgressView {
  exerciseId: string;
  /** Where the exercise first appears in the session. */
  exercisePosition: number;
  result: OverloadResult;
  kind: OverloadKind | null;
  previousValue: number | null;
  currentValue: number | null;
}

export function toProgressView(row: ResultRow): ProgressView {
  return {
    exerciseId: row.exerciseId,
    exercisePosition: row.exercisePosition,
    // The table's CHECK constraints only allow these values.
    result: row.result as OverloadResult,
    kind: row.kind as OverloadKind | null,
    previousValue: row.previousValue === null ? null : Number(row.previousValue),
    currentValue: row.currentValue === null ? null : Number(row.currentValue),
  };
}

/** Throws when an exercise id isn't in the library, so routines and sets never point at nothing. */
export function assertKnownExercises(ids: string[], library: Map<string, LibraryExerciseView>): void {
  const unknown = [...new Set(ids)].filter((id) => !library.has(id));
  if (unknown.length) {
    throw new ValidationError(`Unknown exercise: ${unknown.join(', ')}`, 'UNKNOWN_EXERCISE');
  }
}

export function toRoutineView(routine: RoutineRow, library: Map<string, LibraryExerciseView>) {
  return {
    id: routine.id,
    name: routine.name,
    createdAt: routine.createdAt,
    updatedAt: routine.updatedAt,
    exercises: routine.exercises.map((e) => ({
      exercise: library.get(e.exerciseId) ?? null,
      restSeconds: e.restSeconds,
      targetSets: e.targetSets,
    })),
  };
}
