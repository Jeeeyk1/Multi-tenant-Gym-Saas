import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, type GymTheme } from '../../../context/ThemeContext';
import { UnitSystem } from '../../../constants/enums';
import { FONT, RADIUS, SPACING } from '../../../constants/theme';
import { workoutTypeColor, workoutTypeIcon } from '../../../constants/workout-types';
import { useMyProfile } from '../../../hooks/members';
import { useWorkoutSession } from '../../../hooks/workouts';
import { isUuid } from '../../../lib/client-id';
import { loggedTotals } from '../../../lib/exercise-format';
import { isRetryableError } from '../../../lib/format-error';
import { formatSessionDay, formatSessionTime } from '../../../lib/session-dates';
import { usePullToRefresh } from '../../../lib/use-pull-to-refresh';
import type { WeightUnit } from '../../../lib/units';
import { Text } from '../../../components/Text';
import { EmptyState, ScreenHeader, Skeleton } from '../../../components/ui';
import { SessionExerciseCard } from '../../../components/workout/SessionExerciseCard';
import { WorkoutStatTiles } from '../../../components/workout/WorkoutStatTiles';

const SKELETON_CARDS = 3;

/** One logged session: when, how long, HealthKit numbers, and each exercise's sets. */
export default function WorkoutSessionScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const sessionQ = useWorkoutSession(sessionId);
  const session = sessionQ.data;
  const unit: WeightUnit = useMyProfile().data?.unitSystem === UnitSystem.IMPERIAL ? 'lb' : 'kg';
  const { refreshing, onRefresh } = usePullToRefresh(sessionQ.refetch);
  // Not a UUID, SESSION_NOT_FOUND (data is null), or another 4xx a retry can't fix: not there for this member.
  const isMissing =
    !isUuid(sessionId) ||
    (sessionQ.isSuccess && session === null) ||
    (sessionQ.isError && !isRetryableError(sessionQ.error));

  // Opened from a link with nothing behind it, go to the history instead of nowhere.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(member)/workout-history'));
  const header = <ScreenHeader title="Workout" onBack={goBack} />;

  if (sessionQ.isLoading && !isMissing) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.content}>
          <Skeleton height={120} radius={RADIUS.xl} />
          {Array.from({ length: SKELETON_CARDS }, (_, i) => (
            <Skeleton key={i} height={140} radius={RADIUS.xl} />
          ))}
        </View>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.container}>
        {header}
        {isMissing ? (
          <EmptyState
            icon="barbell-outline"
            title="Workout not found"
            message="It may have been removed."
            action={{ label: 'Go back', onPress: goBack }}
          />
        ) : (
          <EmptyState
            icon="cloud-offline-outline"
            tone="error"
            title="Couldn't load this workout"
            message="Check your connection and try again."
            action={{ label: 'Try again', onPress: () => sessionQ.refetch() }}
          />
        )}
      </View>
    );
  }

  const totals = loggedTotals(session.exercises);
  const typeColor = workoutTypeColor(session.workoutType);
  const noSetsNote =
    session.source === 'healthkit'
      ? 'Imported from Apple Health, so there are no sets to show.'
      : 'No sets were logged in this session.';

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.xl }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summary}>
          <View style={styles.titleRow}>
            <View style={[styles.typeIcon, { backgroundColor: typeColor + '22' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Ionicons name={workoutTypeIcon(session.workoutType)} size={22} color={typeColor} />
            </View>
            <View style={styles.titles}>
              <Text variant="h3" style={{ color: C.text }} accessibilityRole="header">
                {session.routineName ?? session.workoutType}
              </Text>
              <Text variant="caption" style={{ color: C.textSecondary }}>
                {`${formatSessionDay(session.startedAt)} · ${formatSessionTime(session.startedAt)} – ${formatSessionTime(session.endedAt)}`}
              </Text>
              {session.routineName ? (
                <Text variant="caption" style={{ color: C.textMuted }}>
                  {session.workoutType}
                </Text>
              ) : null}
            </View>
          </View>

        </View>

        <WorkoutStatTiles
          stats={{
            durationMinutes: session.durationMinutes,
            exercises: totals.exercises,
            sets: totals.sets,
            volumeKg: totals.volumeKg,
            caloriesBurned: session.caloriesBurned,
            avgHeartRate: session.avgHeartRate,
          }}
          unit={unit}
        />

        {session.exercises.length === 0 ? (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={C.textMuted} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
            <Text variant="label" style={styles.noteText}>
              {noSetsNote}
            </Text>
          </View>
        ) : (
          session.exercises.map((entry, i) => (
            <SessionExerciseCard
              key={`${entry.exercise?.id ?? 'missing'}-${i}`}
              exercise={entry.exercise}
              sets={entry.sets}
              progress={entry.progress}
              unit={unit}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, gap: SPACING.md },
    summary: {
      gap: SPACING.md,
      padding: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 4 },
    typeIcon: { width: 44, height: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
    titles: { flex: 1, minWidth: 0, gap: 2 },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      padding: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
    },
    noteText: { flex: 1, color: C.textMuted, ...FONT.medium },
  });
}
