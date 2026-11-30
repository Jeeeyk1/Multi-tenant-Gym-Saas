import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';
import { RADIUS, SPACING } from '../../../constants/theme';
import { EmptyState, ScreenHeader, Skeleton } from '../../../components/ui';
import { RoutineBuilder } from '../../../components/workout/RoutineBuilder';
import { useDeleteRoutine, useUpdateRoutine, useWorkoutRoutine } from '../../../hooks/workouts';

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

  if (routineQ.data) {
    return <RoutineBuilder routine={routineQ.data} save={update} remove={remove} />;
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
