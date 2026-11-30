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
import { useCachedWorkoutRoutines, useWorkoutSession } from '../../../hooks/workouts';
import { loggedTotals } from '../../../lib/exercise-format';
import { formatSessionDay, formatSessionTime } from '../../../lib/session-dates';
import { formatWeight, type WeightUnit } from '../../../lib/units';
import { Text } from '../../../components/Text';
import { EmptyState, ScreenHeader, Skeleton } from '../../../components/ui';
import { SessionExerciseCard } from '../../../components/workout/SessionExerciseCard';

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
  // Only from the cache: not worth a request just for the name.
  const routineName = useCachedWorkoutRoutines().data?.find((r) => r.id === session?.routineId)?.name ?? null;

  const header = <ScreenHeader title="Workout" onBack={() => router.back()} />;

  if (sessionQ.isLoading) {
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
        {sessionQ.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            tone="error"
            title="Couldn't load this workout"
            message="Check your connection and try again."
            action={{ label: 'Try again', onPress: () => sessionQ.refetch() }}
          />
        ) : (
          <EmptyState
            icon="barbell-outline"
            title="Workout not found"
            message="It may have been removed."
            action={{ label: 'Back to history', onPress: () => router.back() }}
          />
        )}
      </View>
    );
  }

  const totals = loggedTotals(session.exercises);
  const typeColor = workoutTypeColor(session.workoutType);
  const stats = [
    { label: 'Minutes', value: String(session.durationMinutes) },
    ...(session.exercises.length > 0 ? [{ label: 'Sets', value: String(totals.sets) }] : []),
    ...(totals.volumeKg > 0 ? [{ label: `Volume (${unit})`, value: formatWeight(totals.volumeKg, unit) }] : []),
    ...(session.caloriesBurned != null ? [{ label: 'Calories', value: String(session.caloriesBurned) }] : []),
    ...(session.avgHeartRate != null ? [{ label: 'Avg heart rate', value: String(session.avgHeartRate) }] : []),
  ];

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.xl }]}
        refreshControl={
          <RefreshControl refreshing={sessionQ.isRefetching} onRefresh={() => sessionQ.refetch()} tintColor={theme.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summary}>
          <View style={styles.titleRow}>
            <View style={[styles.typeIcon, { backgroundColor: typeColor + '22' }]}>
              <Ionicons name={workoutTypeIcon(session.workoutType)} size={22} color={typeColor} />
            </View>
            <View style={styles.titles}>
              <Text variant="h3" style={{ color: C.text }} accessibilityRole="header">
                {routineName ?? session.workoutType}
              </Text>
              <Text variant="caption" style={{ color: C.textSecondary }}>
                {`${formatSessionDay(session.startedAt)} · ${formatSessionTime(session.startedAt)} – ${formatSessionTime(session.endedAt)}`}
              </Text>
              {routineName ? (
                <Text variant="caption" style={{ color: C.textMuted }}>
                  {session.workoutType}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.stats}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.stat} accessible accessibilityLabel={`${stat.label}: ${stat.value}`}>
                <Text variant="metric" style={{ color: C.text }}>
                  {stat.value}
                </Text>
                <Text variant="caption" style={{ color: C.textMuted }}>
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {session.exercises.length === 0 ? (
          <View style={styles.note}>
            <Ionicons name="stopwatch-outline" size={18} color={C.textMuted} />
            <Text variant="label" style={styles.noteText}>
              A timed session, so there are no sets to show.
            </Text>
          </View>
        ) : (
          session.exercises.map((entry, i) => (
            <SessionExerciseCard key={`${entry.exercise?.id ?? 'missing'}-${i}`} exercise={entry.exercise} sets={entry.sets} unit={unit} />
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
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    stat: {
      flexBasis: '30%',
      flexGrow: 1,
      alignItems: 'center',
      gap: 2,
      paddingVertical: SPACING.sm + 4,
      borderRadius: RADIUS.lg,
      backgroundColor: C.background,
    },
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
