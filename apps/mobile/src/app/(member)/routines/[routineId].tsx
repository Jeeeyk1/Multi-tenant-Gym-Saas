import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';
import { RADIUS, SPACING } from '../../../constants/theme';
import { EmptyState, ScreenHeader, Skeleton } from '../../../components/ui';
import { RoutineBuilder } from '../../../components/workout/RoutineBuilder';
import { useDeleteRoutine, useUpdateRoutine, useWorkoutRoutine } from '../../../hooks/workouts';
import type { WorkoutRoutine } from '../../../types';

const SKELETON_ROWS = 4;

export default function EditRoutineScreen() {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: theme.colors.background },
        skeletons: { paddingHorizontal: SPACING.md, gap: SPACING.sm },
      }),
    [theme.colors.background],
  );

  const routineQ = useWorkoutRoutine(routineId);
  const update = useUpdateRoutine(routineId);
  const remove = useDeleteRoutine(routineId);

  // The first loaded copy keeps the builder mounted even if the routine later drops out of the cached list
  // (a refetch after it was deleted elsewhere, or ROUTINE_NOT_FOUND), so unsaved edits never vanish.
  // The builder takes its draft from this once; the save and delete responses update the cache themselves.
  const [loaded, setLoaded] = useState<WorkoutRoutine | null>(null);
  if (routineQ.data && !loaded) setLoaded(routineQ.data);

  if (loaded) {
    return <RoutineBuilder routine={loaded} save={update} remove={remove} />;
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Edit workout" onBack={() => router.back()} />
      {routineQ.isLoading ? (
        <View style={styles.skeletons}>
          <Skeleton height={56} radius={RADIUS.xl} />
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <Skeleton key={i} height={76} radius={RADIUS.xl} />
          ))}
        </View>
      ) : routineQ.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load this workout"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => routineQ.refetch() }}
        />
      ) : (
        <EmptyState
          icon="barbell-outline"
          title="Workout not found"
          message="It may have been deleted on another device."
          action={{ label: 'Back to my workouts', onPress: () => router.back() }}
        />
      )}
    </View>
  );
}
