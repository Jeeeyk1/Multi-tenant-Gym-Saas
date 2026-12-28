import React, { useMemo, useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet, RefreshControl, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/Text';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';
import { useIsLargeText } from '../../../hooks/large-text';
import { AppLoader } from '../../../components/AppLoader';
import { useWorkoutSessions, useWorkoutSummary } from '../../../hooks/workouts';
import { StartWorkoutSheet } from '../../../components/workout/StartWorkoutSheet';
import { SPACING, RADIUS, FONT } from '../../../constants/theme';
import { workoutTypeIcon } from '../../../constants/workout-types';
import { formatSessionDay, formatSessionTime, spokenMinutes } from '../../../lib/session-dates';
import { usePullToRefresh } from '../../../lib/use-pull-to-refresh';
import { Icon, ListRow, ScreenHeader } from '../../../components/ui';
import type { WorkoutSession } from '../../../types';

function groupByDay(sessions: WorkoutSession[]): { label: string; items: WorkoutSession[] }[] {
  const map = new Map<string, WorkoutSession[]>();
  for (const s of sessions) {
    const key = new Date(s.startedAt).toDateString();
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(s);
  }
  return Array.from(map.entries()).map(([, items]) => ({
    label: formatSessionDay(items[0].startedAt),
    items,
  }));
}

export default function WorkoutHistoryScreen() {
  const largeText = useIsLargeText();
  const [startOpen, setStartOpen] = useState(false);
  const router = useRouter();
  const { theme } = useTheme();
  const C = theme.colors;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: C.background },
        centered: { flex: 1, backgroundColor: C.background, alignItems: 'center', justifyContent: 'center' },

        content: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxl, paddingTop: SPACING.xs },

        // Summary strip
        summaryStrip: {
          flexDirection: 'row',
          backgroundColor: C.surface,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: C.border,
          marginBottom: SPACING.xl,
          overflow: 'hidden',
        },
        summaryItem: { flex: 1, alignItems: 'center', paddingVertical: SPACING.md },
        summaryNum: { fontSize: 22, ...FONT.bold },
        summaryLabel: { fontSize: 11, color: C.textMuted, ...FONT.regular, marginTop: 2 },
        summaryDivider: { width: 1, backgroundColor: C.border, marginVertical: SPACING.sm },
        // At the accessibility sizes the three numbers stack, so labels like "Sessions" keep their words whole.
        summaryStripStacked: { flexDirection: 'column' },
        summaryItemStacked: { flex: 0 },
        summaryDividerStacked: { height: 1, backgroundColor: C.border, marginHorizontal: SPACING.md },

        // Groups
        group: { marginBottom: SPACING.lg },
        groupLabel: {
          fontSize: 12,
          color: C.textMuted,
          ...FONT.semibold,
          marginBottom: SPACING.sm,
        },
        groupCard: {
          backgroundColor: C.surface,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: C.border,
          overflow: 'hidden',
        },
        sessionRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
        sessionRight: { alignItems: 'flex-end' },
        sessionDuration: { fontSize: 14, ...FONT.bold },
        sessionCalories: { fontSize: 11, color: C.textMuted, marginTop: 2 },

        // Load more
        loadMoreBtn: {
          alignItems: 'center',
          paddingVertical: SPACING.md,
          borderWidth: 1,
          borderColor: C.border,
          borderRadius: RADIUS.button,
          marginTop: SPACING.sm,
        },
        loadMoreText: { fontSize: 14, ...FONT.semibold },

        // Empty state
        emptyState: {
          alignItems: 'center',
          paddingTop: SPACING.xxl * 2,
          gap: SPACING.sm,
        },
        emptyIcon: { marginBottom: SPACING.sm },
        emptyTitle: { fontSize: 20, color: C.text, ...FONT.bold },
        emptySub: { fontSize: 14, color: C.textSecondary, textAlign: 'center', marginBottom: SPACING.md },
        emptyBtn: {
          borderRadius: RADIUS.button,
          paddingVertical: 14,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: SPACING.xl,
        },
        emptyBtnText: { fontSize: 15, color: theme.onPrimary, ...FONT.semibold },
      }),
    [C, theme.onPrimary],
  );

  const sessionsQ = useWorkoutSessions();
  // All-time totals from the API, as on Train: the list is paged, so summing it would only count what's loaded.
  const summaryQ = useWorkoutSummary();
  const summary = summaryQ.data;

  // No refetch on focus (coming back from a session detail shouldn't reload the list): logging a session
  // invalidates it, and it refetches when stale anyway.
  const { refreshing, onRefresh } = usePullToRefresh(() => Promise.all([sessionsQ.refetch(), summaryQ.refetch()]));

  const sessions: WorkoutSession[] =
    sessionsQ.data?.pages.flatMap((p) => p.data) ?? [];
  const isLoading = sessionsQ.isLoading;
  const isLoadingMore = sessionsQ.isFetchingNextPage;
  const hasMore = sessionsQ.hasNextPage;

  const loadMore = () => sessionsQ.fetchNextPage();

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <AppLoader />
      </View>
    );
  }

  const groups = groupByDay(sessions);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Workout history" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accentText} />}
        showsVerticalScrollIndicator={false}
      >
        {sessions.length === 0 ? (
          <View style={styles.emptyState}>
            <Icon name="barbell-outline" size={48} color={C.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>No sessions yet</Text>
            <Text style={styles.emptySub}>Start a workout to see your history here</Text>
            <Pressable
              style={[styles.emptyBtn, { backgroundColor: theme.primary }]}
              onPress={() => setStartOpen(true)}
              accessibilityRole="button"
            >
              <Text style={styles.emptyBtnText}>Start workout</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {summary && summary.totalSessions > 0 ? (
              <View style={[styles.summaryStrip, largeText && styles.summaryStripStacked]}>
                {[
                  { label: 'Sessions', spoken: 'Sessions', value: summary.totalSessions },
                  { label: 'Total min', spoken: 'Total minutes', value: summary.totalMinutes },
                  {
                    label: 'Avg min',
                    spoken: 'Average minutes',
                    value: Math.round(summary.totalMinutes / summary.totalSessions),
                  },
                ].map((item, i) => (
                  <React.Fragment key={item.label}>
                    {i > 0 ? <View style={largeText ? styles.summaryDividerStacked : styles.summaryDivider} /> : null}
                    <View style={[styles.summaryItem, largeText && styles.summaryItemStacked]} accessible accessibilityLabel={`${item.spoken}: ${item.value}`}>
                      <Text style={[styles.summaryNum, { color: theme.accentText }]}>{item.value}</Text>
                      <Text style={styles.summaryLabel}>{item.label}</Text>
                    </View>
                  </React.Fragment>
                ))}
              </View>
            ) : null}

            {groups.map((group) => (
              <View key={group.label} style={styles.group}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                <View style={styles.groupCard}>
                  {group.items.map((session, idx) => (
                    <ListRow
                      key={session.id}
                      icon={workoutTypeIcon(session.workoutType)}
                      title={session.workoutType}
                      subtitle={`${formatSessionTime(session.startedAt)} – ${formatSessionTime(session.endedAt)}`}
                      onPress={() => router.push(`/(member)/workout-history/${session.id}`)}
                      style={idx > 0 && styles.sessionRowBorder}
                      accessibilityLabel={`${session.workoutType}, ${formatSessionTime(session.startedAt)}, ${spokenMinutes(session.durationMinutes)}`}
                      accessibilityHint="Opens the session"
                      trailing={
                        <View style={styles.sessionRight}>
                          <Text style={[styles.sessionDuration, { color: theme.accentText }]}>
                            {session.durationMinutes} min
                          </Text>
                          {session.caloriesBurned != null && (
                            <Text style={styles.sessionCalories}>{session.caloriesBurned} kcal</Text>
                          )}
                        </View>
                      }
                    />
                  ))}
                </View>
              </View>
            ))}

            {/* Load more */}
            {hasMore && (
              <Pressable
                style={({ pressed }) => [styles.loadMoreBtn, pressed && { opacity: 0.7 }]}
                onPress={loadMore}
                disabled={isLoadingMore}
              >
                {isLoadingMore ? (
                  <ActivityIndicator color={theme.accentText} size="small" />
                ) : (
                  <Text style={[styles.loadMoreText, { color: theme.accentText }]}>Load more</Text>
                )}
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
      <StartWorkoutSheet visible={startOpen} onClose={() => setStartOpen(false)} />
    </View>
  );
}
