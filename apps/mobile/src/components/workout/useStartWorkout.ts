import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useActiveWorkoutActions, useActiveWorkoutSummary } from '../../context/ActiveWorkoutContext';
import { useWorkout } from '../../context/WorkoutContext';
import { useResolveExerciseNames } from '../../hooks/exercise-library';
import { useFetchLastSets } from '../../hooks/workouts';
import { WORKOUT_LIMITS } from '../../constants/workout-limits';
import { useToast } from '../ui';
import { modeFromHistory, planHintFromReps, type StartExercise, type WorkoutSource } from './active-workout';
import type { LastSets, WorkoutDay, WorkoutRoutine } from '../../types';

/** The resolve endpoint takes at most this many names. */
const MAX_RESOLVE_NAMES = 50;

/**
 * Starting a workout from anywhere (Train, My workouts, the builder, the AI plan). Only one workout runs at a
 * time, timer-only included, so each start first checks for one in progress.
 */
export function useStartWorkout({ onNavigate }: { onNavigate?: () => void } = {}) {
  const router = useRouter();
  const toast = useToast();
  const { activeSession } = useWorkout();
  const summary = useActiveWorkoutSummary();
  const { start, discard } = useActiveWorkoutActions();
  const resolveNames = useResolveExerciseNames();
  const fetchLastSets = useFetchLastSets();
  const [isPreparing, setIsPreparing] = useState(false);

  // Lets a sheet close itself first, so it isn't left open over the next screen. `navigate` returns to the
  // workout screen if it's already in the stack instead of opening a second one.
  const openActive = () => {
    onNavigate?.();
    router.navigate('/(member)/active-workout');
  };
  const openTimer = () => {
    onNavigate?.();
    router.push('/(member)/workout');
  };

  const whenFree = (startNew: () => void) => {
    if (activeSession) {
      Alert.alert('Timed workout in progress', 'Finish it before starting another workout.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open it', onPress: openTimer },
      ]);
      return;
    }
    if (!summary.isRestored) return;
    if (summary.isUnsaved) {
      Alert.alert('Last workout not saved yet', 'Save it before starting another, so its sets are kept.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open it', onPress: openActive },
      ]);
      return;
    }
    if (summary.isActive) {
      Alert.alert('Workout in progress', `${summary.title} is still going.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard it and start',
          style: 'destructive',
          onPress: () => {
            discard();
            startNew();
          },
        },
        { text: 'Resume', onPress: openActive },
      ]);
      return;
    }
    startNew();
  };

  /** Last time's sets decide whether an exercise is timed. Offline, the workout still starts. */
  const withHistory = async (exercises: StartExercise[]): Promise<StartExercise[]> => {
    let history = new Map<string, LastSets>();
    try {
      history = await fetchLastSets(exercises.map((e) => e.exercise.id));
    } catch {
      // No history: everything starts as reps, which the member can switch per exercise.
    }
    return exercises.map((e) => ({ ...e, mode: modeFromHistory(history.get(e.exercise.id)) ?? e.mode }));
  };

  const begin = async (source: WorkoutSource, load: () => Promise<{ exercises: StartExercise[]; unmatched?: string[] }>) => {
    setIsPreparing(true);
    try {
      const { exercises, unmatched } = await load();
      const started = start({ source, exercises: await withHistory(exercises), unmatchedNames: unmatched });
      if (started) openActive();
      else toast.show("Couldn't start the workout. Try again.", { tone: 'error' });
    } catch {
      toast.show("Couldn't load the exercises. Check your connection and try again.", { tone: 'error' });
    } finally {
      setIsPreparing(false);
    }
  };

  const startRoutine = (routine: WorkoutRoutine) =>
    whenFree(() =>
      begin({ type: 'routine', routineId: routine.id, name: routine.name }, async () => ({
        exercises: routine.exercises.flatMap((e) =>
          e.exercise ? [{ exercise: e.exercise, restSeconds: e.restSeconds, targetSets: e.targetSets }] : [],
        ),
      })),
    );

  const startAiDay = (day: WorkoutDay) =>
    whenFree(() =>
      begin({ type: 'ai', day: day.day, focus: day.focus }, async () => {
        const planned = day.sections.flatMap((s) => s.exercises).slice(0, MAX_RESOLVE_NAMES);
        const resolved = await resolveNames.mutateAsync(planned.map((e) => e.name));
        const exercises: StartExercise[] = [];
        const unmatched: string[] = [];
        resolved.forEach((match, i) => {
          const plan = planned[i];
          if (!match.exercise) {
            unmatched.push(plan.name);
            return;
          }
          const { mode, hint } = planHintFromReps(plan.reps);
          exercises.push({
            exercise: match.exercise,
            restSeconds: plan.restSec ?? undefined,
            targetSets: plan.sets ? Math.min(plan.sets, WORKOUT_LIMITS.maxSetsPerExercise) : null,
            mode,
            planHint: hint,
          });
        });
        return { exercises, unmatched };
      }),
    );

  const startEmpty = () => whenFree(() => begin({ type: 'empty' }, async () => ({ exercises: [] })));

  // An open timed workout is resumed rather than blocked.
  const startTimer = () => (activeSession ? openTimer() : whenFree(openTimer));

  /** False until the stored workout has been read; start buttons show as unavailable until then. */
  return { startRoutine, startAiDay, startEmpty, startTimer, isPreparing, isReady: summary.isRestored };
}
