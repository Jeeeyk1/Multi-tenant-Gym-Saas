import type { WorkoutType } from '../types';
import { type IconName } from '../components/ui';

export interface WorkoutTypeMeta {
  type: WorkoutType;
  icon: IconName;
}

/** How each workout type is shown on the workout, Train, history and calendar screens. Tiles take the gym's colour. */
export const WORKOUT_TYPES: WorkoutTypeMeta[] = [
  { type: 'Strength', icon: 'barbell' },
  { type: 'Cardio', icon: 'walk' },
  { type: 'HIIT', icon: 'flash' },
  { type: 'CrossFit', icon: 'flame' },
  { type: 'Yoga', icon: 'body' },
  { type: 'Other', icon: 'ellipsis-horizontal' },
];

export const DEFAULT_WORKOUT_ICON: IconName = 'barbell';

const BY_TYPE: Record<string, WorkoutTypeMeta> = Object.fromEntries(
  WORKOUT_TYPES.map((meta) => [meta.type, meta]),
);

export function workoutTypeIcon(type: string): IconName {
  return BY_TYPE[type]?.icon ?? DEFAULT_WORKOUT_ICON;
}
