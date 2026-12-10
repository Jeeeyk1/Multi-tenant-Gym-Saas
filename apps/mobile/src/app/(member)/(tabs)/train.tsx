import React, { useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, ScrollView, Pressable, StyleSheet, RefreshControl } from 'react-native';
import { Text } from '../../../components/Text';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';
import { AppLoader } from '../../../components/AppLoader';
import { Button, Icon, PressableScale, Skeleton, StatusBarFill } from '../../../components/ui';
import { RoutineCard } from '../../../components/workout/RoutineCard';
import { DeloadWeekCard } from '../../../components/workout/DeloadWeekCard';
import { StartWorkoutSheet } from '../../../components/workout/StartWorkoutSheet';
import { useStartWorkout } from '../../../components/workout/useStartWorkout';
import { useActiveWorkoutSummary } from '../../../context/ActiveWorkoutContext';
import { useWorkout } from '../../../context/WorkoutContext';
import { useDeloadWeeks, useWorkoutRoutines, useWorkoutSessions, useWorkoutSummary } from '../../../hooks/workouts';
import { countDayStreak } from '../../../lib/day-streak';
import { SPACING, RADIUS, FONT } from '../../../constants/theme';
import { workoutTypeMeta, DEFAULT_WORKOUT_ICON, DEFAULT_WORKOUT_COLOR } from '../../../constants/workout-types';
import { formatSessionDay, formatSessionTime, spokenMinutes } from '../../../lib/session-dates';
import { usePullToRefresh } from '../../../lib/use-pull-to-refresh';
import type { WorkoutSession } from '../../../types';

/** How many saved workouts Train shows before "See all". */
const TRAIN_ROUTINES = 3;

function startOfWeek(): Date {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}


export default function TrainScreen() {
  const router = useRouter();
  // Tab screens hide the header, so keep content clear of the notch / status bar.
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const { activeSession } = useWorkout();
  const activeWorkout = useActiveWorkoutSummary();
  const { startRoutine, isReady } = useStartWorkout();
  const [startOpen, setStartOpen] = useState(false);

  const sessionsQ = useWorkoutSessions(20);
  const summaryQ = useWorkoutSummary();
  const routinesQ = useWorkoutRoutines();
  const summary = summaryQ.data;
  const routines = routinesQ.data ?? [];
  const sessions: WorkoutSession[] = sessionsQ.data?.pages[0]?.data ?? [];
  const isLoading = sessionsQ.isLoading;
  // No refetch on focus: logging a session invalidates these, and they refetch when stale anyway.
  // Same query as DeloadWeekCard's, so a pull refreshes the card too.
  const deloadQ = useDeloadWeeks();
  const { refreshing, onRefresh } = usePullToRefresh(() =>
    Promise.all([sessionsQ.refetch(), summaryQ.refetch(), routinesQ.refetch(), deloadQ.refetch()]),
  );

  const weekStart = startOfWeek();
  const weekSessions = sessions.filter((s) => new Date(s.startedAt) >= weekStart);
  const weekMinutes = weekSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  // Workout days in a row (different from the check-in streak on Home, so it's labelled "Workout streak").
  const streak = countDayStreak(sessions.map((ss) => ss.startedAt));
  const recentSessions = sessions.slice(0, 3);

  const s = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    content: { padding: SPACING.lg, paddingBottom: SPACING.xxl },
    centered: { flex: 1, backgroundColor: C.background, alignItems: 'center', justifyContent: 'center' },
    pageTitle: { color: C.text, marginBottom: SPACING.lg },
    resumeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.success + '50',
      paddingHorizontal: SPACING.md,
      paddingVertical: 14,
      marginBottom: SPACING.md,
    },
    linkCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: SPACING.md,
      paddingVertical: 14,
      marginBottom: SPACING.lg,
    },
    resumeTitle: { fontSize: 14, color: C.text, ...FONT.semibold },
    resumeSub: { fontSize: 12, color: C.textSecondary, marginTop: 2 },
    statsRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.lg },
    statCard: {
      flex: 1,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingVertical: SPACING.md,
      alignItems: 'center',
      gap: 4,
    },
    statNum: { fontSize: 22, ...FONT.bold },
    statLabel: { fontSize: 11, color: C.textMuted, ...FONT.regular, textAlign: 'center' },
    startCardWrap: { marginBottom: SPACING.xl },
    startCard: { borderRadius: RADIUS.xl, padding: SPACING.lg },
    startCardContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    startEyebrow: {
      fontSize: 12,
      color: theme.onPrimary,
      ...FONT.semibold,
      marginBottom: 4,
    },
    startTitle: { fontSize: 22, color: theme.onPrimary, ...FONT.bold },
    startIconBubble: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.onPrimary + '1F',
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: SPACING.sm,
    },
    sectionTitle: {
      fontSize: 12,
      color: C.textMuted,
      ...FONT.semibold,
    },
    sectionLink: { fontSize: 13, ...FONT.semibold },
    routineList: { gap: SPACING.sm, marginBottom: SPACING.lg },
    routineEmpty: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      padding: SPACING.lg,
      alignItems: 'center',
      gap: SPACING.xs,
      marginBottom: SPACING.lg,
    },
    routineEmptyButton: { marginTop: SPACING.sm },
    routineError: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingLeft: SPACING.md,
      paddingVertical: SPACING.xs,
      marginBottom: SPACING.lg,
    },
    sessionList: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      overflow: 'hidden',
      marginBottom: SPACING.sm,
    },
    sessionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: SPACING.md,
      paddingVertical: 14,
      gap: SPACING.sm,
    },
    sessionRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
    sessionIconBubble: {
      width: 40,
      height: 40,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sessionMeta: { flex: 1 },
    sessionType: { fontSize: 14, color: C.text, ...FONT.semibold },
    sessionTime: { fontSize: 12, color: C.textSecondary, marginTop: 2 },
    sessionDuration: { fontSize: 14, ...FONT.bold },
    emptyCard: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      padding: SPACING.xl,
      alignItems: 'center',
      gap: SPACING.xs,
      marginBottom: SPACING.sm,
    },
    emptyIcon: { marginBottom: 4 },
    emptyTitle: { fontSize: 16, color: C.text, ...FONT.semibold },
    emptySub: { fontSize: 13, color: C.textSecondary, textAlign: 'center' },
    allTimeCard: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      overflow: 'hidden',
    },
    allTimeRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.md,
      paddingVertical: 14,
    },
    allTimeRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
    allTimeLabel: { fontSize: 14, color: C.textSecondary, ...FONT.regular },
    allTimeValue: { fontSize: 14, color: C.text, ...FONT.semibold },
  }), [C, theme.onPrimary]);

  if (isLoading) {
    return (
      <View style={s.centered}>
        <AppLoader />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={s.container}
        contentContainerStyle={[s.content, { paddingTop: insets.top + SPACING.sm }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        <Text variant="h1" style={s.pageTitle} accessibilityRole="header">
          Train
        </Text>

        {activeSession || activeWorkout.isActive ? (
          <PressableScale
            style={s.resumeCard}
            onPress={() => (activeSession ? router.push('/(member)/workout') : router.navigate('/(member)/active-workout'))}
            accessibilityRole="button"
            accessibilityLabel={`${activeWorkout.isUnsaved ? 'Workout not saved yet' : 'Workout in progress'}, ${
              activeSession
                ? `${activeSession.workoutType}, tap to resume`
                : `${activeWorkout.title}, ${activeWorkout.isUnsaved ? 'tap to retry' : 'tap to resume'}`
            }`}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.success }} />
            <View style={{ flex: 1 }}>
              <Text style={s.resumeTitle}>{activeWorkout.isUnsaved ? 'Workout not saved yet' : 'Workout in progress'}</Text>
              <Text style={s.resumeSub}>
                {activeSession
                  ? `${activeSession.workoutType} · tap to resume`
                  : `${activeWorkout.title} · ${activeWorkout.isUnsaved ? 'tap to retry' : 'tap to resume'}`}
              </Text>
            </View>
            <Icon name="chevron-forward" size={20} color={C.textMuted} />
          </PressableScale>
        ) : null}

        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={[s.statNum, { color: theme.primary }]}>{weekSessions.length}</Text>
            <Text style={s.statLabel}>This week</Text>
          </View>
          <View style={s.statCard}>
            <Text style={[s.statNum, { color: theme.primary }]}>{weekMinutes}</Text>
            <Text style={s.statLabel}>Minutes</Text>
          </View>
          <View style={s.statCard}>
            <Text style={[s.statNum, { color: theme.primary }]}>{streak}</Text>
            <Text style={s.statLabel}>Workout streak</Text>
          </View>
        </View>

        {!activeSession && !activeWorkout.isActive && (
          <Pressable
            onPress={() => setStartOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Start workout"
            accessibilityHint="Choose a saved workout, today's plan, an empty workout or timer only"
            style={({ pressed }) => [s.startCardWrap, pressed && { opacity: 0.9 }]}
          >
            <LinearGradient
              colors={theme.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={s.startCard}
            >
              <View style={s.startCardContent}>
                <View>
                  <Text style={s.startEyebrow}>Ready to train?</Text>
                  <Text style={s.startTitle}>Start workout</Text>
                </View>
                <View style={s.startIconBubble}>
                  <Icon name="barbell" size={32} color={theme.onPrimary} />
                </View>
              </View>
            </LinearGradient>
          </Pressable>
        )}

        <PressableScale
          onPress={() => router.push('/(member)/leaderboard')}
          style={s.linkCard}
          accessibilityRole="button"
          accessibilityLabel="Leaderboard"
        >
          <Icon name="trophy-outline" size={24} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={s.resumeTitle}>Leaderboard</Text>
            <Text style={s.resumeSub}>See where you rank on each lift</Text>
          </View>
          <Icon name="chevron-forward" size={20} color={C.textMuted} />
        </PressableScale>

        <PressableScale
          onPress={() => router.push('/(member)/calendar?tab=workouts')}
          style={s.linkCard}
          accessibilityRole="button"
          accessibilityLabel="Progress calendar"
        >
          <Icon name="calendar-outline" size={24} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={s.resumeTitle}>Progress calendar</Text>
            <Text style={s.resumeSub}>Your training days and nutrition at a glance</Text>
          </View>
          <Icon name="chevron-forward" size={20} color={C.textMuted} />
        </PressableScale>

        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle} accessibilityRole="header">My workouts</Text>
          {routines.length > 0 && (
            <PressableScale onPress={() => router.push('/(member)/routines')} hitSlop={12} accessibilityRole="button">
              <Text style={[s.sectionLink, { color: theme.primary }]}>See all</Text>
            </PressableScale>
          )}
        </View>

        {routinesQ.isLoading ? (
          <View style={s.routineList}>
            <Skeleton height={70} radius={RADIUS.xl} />
            <Skeleton height={70} radius={RADIUS.xl} />
          </View>
        ) : routinesQ.isError ? (
          <View style={s.routineError}>
            <Text style={s.resumeSub}>Couldn&apos;t load your workouts</Text>
            <Button label="Try again" variant="ghost" size="compact" onPress={() => routinesQ.refetch()} />
          </View>
        ) : routines.length === 0 ? (
          <View style={s.routineEmpty}>
            <Icon name="albums-outline" size={32} color={theme.primary} style={s.emptyIcon} />
            <Text style={s.emptyTitle}>Build your first workout</Text>
            <Text style={s.emptySub}>Save your go-to exercises, like Push day, and reuse them any day.</Text>
            <Button
              label="Create a workout"
              icon="add"
              variant="secondary"
              size="compact"
              onPress={() => router.push('/(member)/routines/new')}
              style={s.routineEmptyButton}
            />
          </View>
        ) : (
          <View style={s.routineList}>
            {routines.slice(0, TRAIN_ROUTINES).map((routine) => (
              <RoutineCard
                key={routine.id}
                routine={routine}
                onPress={() => router.push(`/(member)/routines/${routine.id}`)}
                onStart={() => startRoutine(routine)}
                startDisabled={!isReady}
              />
            ))}
          </View>
        )}

        <DeloadWeekCard />

        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle}>Recent sessions</Text>
          {sessions.length > 0 && (
            <Pressable onPress={() => router.push('/(member)/workout-history')}>
              <Text style={[s.sectionLink, { color: theme.primary }]}>View all</Text>
            </Pressable>
          )}
        </View>

        {recentSessions.length === 0 ? (
          <View style={s.emptyCard}>
            <Icon name="barbell-outline" size={48} color={C.textMuted} style={s.emptyIcon} />
            <Text style={s.emptyTitle}>No sessions yet</Text>
            <Text style={s.emptySub}>Complete your first workout to see it here</Text>
          </View>
        ) : (
          <View style={s.sessionList}>
            {recentSessions.map((session, idx) => {
              const meta = workoutTypeMeta(session.workoutType);
              const iconColor = meta?.color ?? DEFAULT_WORKOUT_COLOR;
              return (
                <PressableScale
                  key={session.id}
                  onPress={() => router.push(`/(member)/workout-history/${session.id}`)}
                  style={[s.sessionRow, idx > 0 && s.sessionRowBorder]}
                  accessibilityRole="button"
                  accessibilityLabel={`${session.workoutType}, ${formatSessionDay(session.startedAt)}, ${spokenMinutes(session.durationMinutes)}`}
                  accessibilityHint="Opens the session"
                >
                  <View style={[s.sessionIconBubble, { backgroundColor: iconColor + '22' }]}>
                    <Icon name={meta?.icon ?? DEFAULT_WORKOUT_ICON} size={20} color={iconColor} />
                  </View>
                  <View style={s.sessionMeta}>
                    <Text style={s.sessionType}>{session.workoutType}</Text>
                    <Text style={s.sessionTime}>
                      {formatSessionDay(session.startedAt)} · {formatSessionTime(session.startedAt)}
                    </Text>
                  </View>
                  <Text style={[s.sessionDuration, { color: theme.primary }]}>
                    {session.durationMinutes} min
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        )}

        {summary && summary.totalSessions > 0 && (
          <>
            <View style={[s.sectionHeader, { marginTop: SPACING.xl }]}>
              <Text style={s.sectionTitle}>All time</Text>
            </View>
            <View style={s.allTimeCard}>
              <View style={s.allTimeRow}>
                <Text style={s.allTimeLabel}>Total sessions</Text>
                <Text style={s.allTimeValue}>{summary.totalSessions}</Text>
              </View>
              <View style={[s.allTimeRow, s.allTimeRowBorder]}>
                <Text style={s.allTimeLabel}>Total minutes</Text>
                <Text style={s.allTimeValue}>{summary.totalMinutes}</Text>
              </View>
              <View style={[s.allTimeRow, s.allTimeRowBorder, { borderBottomWidth: 0 }]}>
                <Text style={s.allTimeLabel}>Most trained</Text>
                <Text style={s.allTimeValue}>{summary.mostTrainedType ?? '—'}</Text>
              </View>
            </View>
          </>
        )}
        <StartWorkoutSheet visible={startOpen} onClose={() => setStartOpen(false)} />
      </ScrollView>
      <StatusBarFill />
    </>
  );
}
