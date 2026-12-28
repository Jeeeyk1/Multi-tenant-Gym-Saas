import React, { useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, ScrollView, Pressable, StyleSheet, RefreshControl } from 'react-native';
import { Text } from '../../../components/Text';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';
import { AppLoader } from '../../../components/AppLoader';
import { Button, Icon, ListRow, PressableScale, Skeleton, StatusBarFill } from '../../../components/ui';
import { RoutineCard } from '../../../components/workout/RoutineCard';
import { DeloadWeekCard } from '../../../components/workout/DeloadWeekCard';
import { useIsLargeText } from '../../../hooks/large-text';
import { StartWorkoutSheet } from '../../../components/workout/StartWorkoutSheet';
import { MembershipReadOnlyNote } from '../../../components/membership/MembershipReadOnlyNote';
import { useStartWorkout } from '../../../components/workout/useStartWorkout';
import { useActiveWorkoutSummary } from '../../../context/ActiveWorkoutContext';
import { useWorkout } from '../../../context/WorkoutContext';
import { useDeloadWeeks, useWorkoutRoutines, useWorkoutSessions, useWorkoutSummary } from '../../../hooks/workouts';
import { overloadStreakWeeks } from '../../../components/badges/badge-labels';
import { useBadgeCollection } from '../../../hooks/badges';
import { useMyProfile } from '../../../hooks/members';
import { SPACING, RADIUS, FONT } from '../../../constants/theme';
import { workoutTypeIcon } from '../../../constants/workout-types';
import { formatSessionDay, formatSessionTime, spokenMinutes } from '../../../lib/session-dates';
import { usePullToRefresh } from '../../../lib/use-pull-to-refresh';
import type { WorkoutSession } from '../../../types';

/** How many saved workouts Train shows before "See all". */
const TRAIN_ROUTINES = 3;
const DAYS_PER_WEEK = 7;

/** Monday 00:00 this week on this device. Weeks start on Monday, as on the progress calendar and for deload weeks. */
function startOfWeek(): Date {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
  d.setHours(0, 0, 0, 0);
  return d;
}


export default function TrainScreen() {
  const router = useRouter();
  // Tab screens hide the header, so keep content clear of the notch / status bar.
  const insets = useSafeAreaInsets();
  const largeText = useIsLargeText();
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
  const profileQ = useMyProfile();
  const collectionQ = useBadgeCollection();
  const { refreshing, onRefresh } = usePullToRefresh(() =>
    Promise.all([sessionsQ.refetch(), summaryQ.refetch(), routinesQ.refetch(), deloadQ.refetch(), collectionQ.refetch()]),
  );

  const weekStart = startOfWeek();
  const weekSessions = sessions.filter((s) => new Date(s.startedAt) >= weekStart);
  const weekMinutes = weekSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const weeklyGoal = profileQ.data?.daysPerWeek ?? null;
  const overloadStreak = collectionQ.data ? overloadStreakWeeks(collectionQ.data) : null;
  const stats = [
    {
      value: weeklyGoal ? `${weekSessions.length} of ${weeklyGoal}` : String(weekSessions.length),
      label: 'Workouts this week',
      spoken: weeklyGoal
        ? `This week: ${weekSessions.length} of ${weeklyGoal} workouts`
        : `This week: ${weekSessions.length} ${weekSessions.length === 1 ? 'workout' : 'workouts'}`,
    },
    { value: String(weekMinutes), label: 'Minutes this week', spoken: `This week: ${spokenMinutes(weekMinutes)}` },
    // The same streak the overload badges count; left out for a gym without them.
    ...(overloadStreak !== null
      ? [
          {
            value: `${overloadStreak} ${overloadStreak === 1 ? 'week' : 'weeks'}`,
            label: 'Overload streak',
            spoken: `Overload streak: ${overloadStreak} ${overloadStreak === 1 ? 'week' : 'weeks'}`,
          },
        ]
      : []),
  ];
  const recentSessions = sessions.slice(0, 3);

  const s = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl },
    centered: { flex: 1, backgroundColor: C.background, alignItems: 'center', justifyContent: 'center' },
    pageTitle: { color: C.text, marginBottom: SPACING.lg },
    readOnlyNote: { marginBottom: SPACING.md },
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
    linkCard: { marginBottom: SPACING.md },
    lastLinkCard: { marginBottom: SPACING.lg },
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
      paddingHorizontal: SPACING.sm,
      alignItems: 'center',
      gap: 4,
    },
    // In the stacked column, flex: 1 would size the tiles from a zero basis instead of their content.
    statCardStacked: { flex: 0 },
    statNum: { fontSize: 22, ...FONT.bold },
    statLabel: { fontSize: 11, color: C.textMuted, ...FONT.regular, textAlign: 'center' },
    startCardWrap: { marginBottom: SPACING.xl },
    startCard: { borderRadius: RADIUS.xl, padding: SPACING.lg },
    startCardContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md },
    // Takes the room left by the icon, so the title wraps instead of pushing the icon off the card.
    startText: { flex: 1 },
    // At the accessibility sizes side-by-side items stack, so labels wrap at word boundaries and values stay on screen.
    stacked: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' },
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
    // Wraps, so at the accessibility sizes the link drops under the title instead of running off the screen.
    sectionHeader: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      columnGap: SPACING.sm,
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
    sessionRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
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
    deload: { marginTop: SPACING.lg },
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
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accentText} />
        }
        showsVerticalScrollIndicator={false}
      >
        <Text variant="h1" style={s.pageTitle} accessibilityRole="header">
          Train
        </Text>

        <MembershipReadOnlyNote what="Logging workouts is" testID="membership-read-only-note-train" style={s.readOnlyNote} />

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

        <View style={[s.statsRow, largeText && s.stacked]}>
          {stats.map((stat) => (
            <View key={stat.label} style={[s.statCard, largeText && s.statCardStacked]} accessible accessibilityLabel={stat.spoken}>
              <Text style={[s.statNum, { color: theme.accentText }]} numberOfLines={1}>
                {stat.value}
              </Text>
              <Text style={s.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {!activeSession && !activeWorkout.isActive && (
          <Pressable
            onPress={() => setStartOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Start workout"
            accessibilityHint="Opens the ways to start a workout"
            style={({ pressed }) => [s.startCardWrap, pressed && { opacity: 0.9 }]}
          >
            <View style={[s.startCard, { backgroundColor: theme.primary }]}>
              <View style={s.startCardContent}>
                <View style={s.startText}>
                  <Text style={s.startEyebrow}>Ready to train?</Text>
                  <Text style={s.startTitle}>Start workout</Text>
                </View>
                <View style={s.startIconBubble}>
                  <Icon name="barbell" size={32} color={theme.onPrimary} />
                </View>
              </View>
            </View>
          </Pressable>
        )}

        <ListRow
          card
          icon="trophy"
          title="Leaderboard"
          subtitle="See where you rank on each lift"
          onPress={() => router.push('/(member)/leaderboard')}
          style={s.linkCard}
          accessibilityLabel="Leaderboard"
        />

        <ListRow
          card
          icon="calendar"
          title="Progress calendar"
          subtitle="Your training days and nutrition at a glance"
          onPress={() => router.push('/(member)/calendar?tab=workouts')}
          style={s.lastLinkCard}
          accessibilityLabel="Progress calendar"
        />

        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle} accessibilityRole="header">My workouts</Text>
          {routines.length > 0 && (
            <PressableScale onPress={() => router.push('/(member)/routines')} hitSlop={12} accessibilityRole="button">
              <Text style={[s.sectionLink, { color: theme.accentText }]}>See all</Text>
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
            <Icon name="albums-outline" size={32} color={theme.accentText} style={s.emptyIcon} />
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

        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle}>Recent sessions</Text>
          {sessions.length > 0 && (
            <Pressable onPress={() => router.push('/(member)/workout-history')}>
              <Text style={[s.sectionLink, { color: theme.accentText }]}>View all</Text>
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
            {recentSessions.map((session, idx) => (
              <ListRow
                key={session.id}
                icon={workoutTypeIcon(session.workoutType)}
                title={session.workoutType}
                subtitle={`${formatSessionDay(session.startedAt)} · ${formatSessionTime(session.startedAt)}`}
                onPress={() => router.push(`/(member)/workout-history/${session.id}`)}
                style={idx > 0 && s.sessionRowBorder}
                accessibilityLabel={`${session.workoutType}, ${formatSessionDay(session.startedAt)}, ${spokenMinutes(session.durationMinutes)}`}
                accessibilityHint="Opens the session"
                trailing={
                  <Text style={[s.sessionDuration, { color: theme.accentText }]}>{session.durationMinutes} min</Text>
                }
              />
            ))}
          </View>
        )}

        <View style={s.deload}>
          <DeloadWeekCard />
        </View>

        {summary && summary.totalSessions > 0 && (
          <>
            <View style={[s.sectionHeader, { marginTop: SPACING.xl }]}>
              <Text style={s.sectionTitle}>All time</Text>
            </View>
            <View style={s.allTimeCard}>
              <View style={[s.allTimeRow, largeText && s.stacked]} accessible accessibilityLabel={`Total sessions: ${summary.totalSessions}`}>
                <Text style={s.allTimeLabel}>Total sessions</Text>
                <Text style={s.allTimeValue}>{summary.totalSessions}</Text>
              </View>
              <View
                style={[s.allTimeRow, s.allTimeRowBorder, largeText && s.stacked]}
                accessible
                accessibilityLabel={`Total minutes: ${summary.totalMinutes}`}
              >
                <Text style={s.allTimeLabel}>Total minutes</Text>
                <Text style={s.allTimeValue}>{summary.totalMinutes}</Text>
              </View>
              <View
                style={[s.allTimeRow, s.allTimeRowBorder, { borderBottomWidth: 0 }, largeText && s.stacked]}
                accessible
                accessibilityLabel={`Most trained: ${summary.mostTrainedType ?? 'none yet'}`}
              >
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
