import React, { useMemo } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../../../context/ThemeContext';
import { ROUTINE_LIMITS } from '../../../constants/routine-limits';
import { RADIUS, SPACING } from '../../../constants/theme';
import { EmptyState, PressableScale, ScreenHeader, Skeleton, useToast } from '../../../components/ui';
import { RoutineCard } from '../../../components/workout/RoutineCard';
import { useWorkoutRoutines } from '../../../hooks/workouts';

const SKELETON_ROWS = 3;
/** Rows past this many appear without the staggered entrance, so long lists don't feel slow. */
const STAGGERED_ROWS = 8;
const STAGGER_MS = 40;

export default function RoutinesScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: C.background },
        list: { paddingHorizontal: SPACING.md, gap: SPACING.sm },
        newButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -SPACING.sm },
      }),
    [C],
  );

  const routinesQ = useWorkoutRoutines();
  const routines = routinesQ.data ?? [];

  // The API enforces the limit too; checking first saves building a workout that can't be saved.
  const openNew = () => {
    if (routines.length >= ROUTINE_LIMITS.maxRoutines) {
      toast.show(`You can save up to ${ROUTINE_LIMITS.maxRoutines} workouts`, { tone: 'error' });
      return;
    }
    router.push('/(member)/routines/new');
  };

  const renderBody = () => {
    if (routinesQ.isLoading) {
      return (
        <View style={styles.list}>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <Skeleton key={i} height={70} radius={RADIUS.xl} />
          ))}
        </View>
      );
    }
    if (routinesQ.isError) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load your workouts"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => routinesQ.refetch() }}
        />
      );
    }
    if (routines.length === 0) {
      return (
        <EmptyState
          icon="barbell-outline"
          title="No workouts yet"
          message="Save the exercises you do on a training day, like Push day, and reuse them any time."
          action={{ label: 'Create a workout', onPress: openNew }}
        />
      );
    }
    return (
      <FlatList
        data={routines}
        keyExtractor={(r) => r.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + SPACING.xl }]}
        refreshControl={
          <RefreshControl refreshing={routinesQ.isRefetching} onRefresh={() => routinesQ.refetch()} tintColor={theme.primary} />
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={index < STAGGERED_ROWS ? FadeInDown.delay(index * STAGGER_MS).springify().damping(18) : undefined}>
            <RoutineCard routine={item} onPress={() => router.push(`/(member)/routines/${item.id}`)} />
          </Animated.View>
        )}
      />
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="My workouts"
        onBack={() => router.back()}
        right={
          <PressableScale onPress={openNew} style={styles.newButton} accessibilityRole="button" accessibilityLabel="New workout">
            <Ionicons name="add" size={28} color={theme.primary} />
          </PressableScale>
        }
      />
      {renderBody()}
    </View>
  );
}
