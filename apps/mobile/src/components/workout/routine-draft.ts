import { ROUTINE_LIMITS } from '../../constants/routine-limits';
import type { LibraryExercise, SaveWorkoutRoutineInput, WorkoutRoutine } from '../../types';

export interface RoutineDraftItem {
  /** Client-side id: the same exercise can appear twice, so the exercise id can't be the key. */
  key: string;
  /** Null when the exercise has been removed from the library; it must be removed before saving. */
  exercise: LibraryExercise | null;
  restSeconds: number;
  targetSets: number | null;
}

export interface RoutineDraft {
  name: string;
  items: RoutineDraftItem[];
}

export type RoutineDraftAction =
  | { type: 'rename'; name: string }
  | { type: 'add'; exercises: LibraryExercise[] }
  | { type: 'remove'; key: string }
  /** Puts a removed item back where it was (undo). */
  | { type: 'restore'; item: RoutineDraftItem; index: number }
  | { type: 'move'; from: number; to: number }
  | { type: 'setRest'; key: string; restSeconds: number }
  | { type: 'setTargetSets'; key: string; targetSets: number | null };

let lastKey = 0;
function nextKey(): string {
  lastKey += 1;
  return `item-${lastKey}`;
}

export function draftFromRoutine(routine: WorkoutRoutine | null): RoutineDraft {
  if (!routine) return { name: '', items: [] };
  return {
    name: routine.name,
    items: routine.exercises.map((e) => ({
      key: nextKey(),
      exercise: e.exercise,
      restSeconds: e.restSeconds,
      targetSets: e.targetSets,
    })),
  };
}

export function routineDraftReducer(draft: RoutineDraft, action: RoutineDraftAction): RoutineDraft {
  switch (action.type) {
    case 'rename':
      return { ...draft, name: action.name };
    case 'add': {
      const room = ROUTINE_LIMITS.maxExercises - draft.items.length;
      const added = action.exercises.slice(0, room).map((exercise) => ({
        key: nextKey(),
        exercise,
        restSeconds: ROUTINE_LIMITS.defaultRestSeconds,
        targetSets: null,
      }));
      return { ...draft, items: [...draft.items, ...added] };
    }
    case 'remove':
      return { ...draft, items: draft.items.filter((i) => i.key !== action.key) };
    case 'restore': {
      if (draft.items.length >= ROUTINE_LIMITS.maxExercises) return draft;
      const items = [...draft.items];
      items.splice(Math.min(action.index, items.length), 0, action.item);
      return { ...draft, items };
    }
    case 'move': {
      const items = [...draft.items];
      const [moved] = items.splice(action.from, 1);
      items.splice(action.to, 0, moved);
      return { ...draft, items };
    }
    case 'setRest':
      return { ...draft, items: draft.items.map((i) => (i.key === action.key ? { ...i, restSeconds: action.restSeconds } : i)) };
    case 'setTargetSets':
      return { ...draft, items: draft.items.map((i) => (i.key === action.key ? { ...i, targetSets: action.targetSets } : i)) };
  }
}

/** What the API would store, so two drafts can be compared regardless of item keys. */
function fingerprint(draft: RoutineDraft): string {
  return JSON.stringify([draft.name.trim(), draft.items.map((i) => [i.exercise?.id ?? null, i.restSeconds, i.targetSets])]);
}

export function hasChanges(draft: RoutineDraft, initial: RoutineDraft): boolean {
  return fingerprint(draft) !== fingerprint(initial);
}

export type DraftProblem = 'missingName' | 'noExercises' | 'unavailableExercise';

/** The first thing stopping the draft from being saved, or null when it can be saved. */
export function draftProblem(draft: RoutineDraft): DraftProblem | null {
  if (!draft.name.trim()) return 'missingName';
  if (draft.items.length === 0) return 'noExercises';
  if (draft.items.some((i) => !i.exercise)) return 'unavailableExercise';
  return null;
}

/** Only call once draftProblem() returns null. */
export function toSaveInput(draft: RoutineDraft): SaveWorkoutRoutineInput {
  return {
    name: draft.name.trim(),
    exercises: draft.items.flatMap((i) =>
      i.exercise
        ? [{ exerciseId: i.exercise.id, restSeconds: i.restSeconds, targetSets: i.targetSets ?? undefined }]
        : [],
    ),
  };
}
