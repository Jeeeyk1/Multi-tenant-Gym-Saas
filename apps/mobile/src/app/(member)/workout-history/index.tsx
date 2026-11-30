import React, { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { View, ScrollView, Pressable, StyleSheet, RefreshControl, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../context/ThemeContext';
import { AppLoader } from '../../../components/AppLoader';
import { useWorkoutSessions } from '../../../hooks/workouts';
import { StartWorkoutSheet } from '../../../components/workout/StartWorkoutSheet';
import { SPACING, RADIUS, FONT } from '../../../constants/theme';
import { workoutTypeIcon, workoutTypeColor } from '../../../constants/workout-types';
import { formatSessionDay, formatSessionTime } from '../../../lib/session-dates';
import { PressableScale } from '../../../components/ui';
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
  const [startOpen, setStartOpen] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: C.background },
        centered: { flex: 1, backgroundColor: C.background, alignItems: 'center', justifyContent: 'center' },

        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: SPACING.lg,
          paddingBottom: SPACING.md,
        },
        headerTitle: { fontSize: 17, color: C.text, ...FONT.semibold },
        headerSpacer: { width: 34 },
        // 44pt tap target; pulled left so the chevron lines up with the content edge.
  backBtn: { width: 44, height: 44, justifyContent: 'center', marginLeft: -10 },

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
        sessionRow: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: SPACING.md,
          paddingVertical: 14,
          gap: SPACING.sm,
        },
        sessionRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
        typeIconBubble: {
          width: 44,
          height: 44,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        },
        sessionMeta: { flex: 1 },
        sessionType: { fontSize: 14, color: C.text, ...FONT.semibold },
        sessionTime: { fontSize: 12, color: C.textSecondary, marginTop: 2 },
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

  // Depend on the stable `refetch` — not the whole query object, whose identity changes every
  // render. Depending on `sessionsQ` made the callback new each render, so useFocusEffect re-ran
  // it on every render while focused, and each refetch re-rendered → an unbounded request loop.
  const { refetch: refetchSessions } = sessionsQ;
  useFocusEffect(useCallback(() => { refetchSessions(); }, [refetchSessions]));

  const sessions: WorkoutSession[] =
    sessionsQ.data?.pages.flatMap((p) => p.data) ?? [];
  const isLoading = sessionsQ.isLoading;
  const isLoadingMore = sessionsQ.isFetchingNextPage;
  const refreshing = sessionsQ.isRefetching && !isLoadingMore;
  const hasMore = sessionsQ.hasNextPage;

  const onRefresh = () => sessionsQ.refetch();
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
      <View style={[styles.header, { paddingTop: insets.top + SPACING.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={C.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Workout history</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {sessions.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="barbell-outline" size={48} color={C.textMuted} style={styles.emptyIcon} />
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
            {/* Summary strip */}
            <View style={styles.summaryStrip}>
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryNum, { color: theme.primary }]}>{sessions.length}</Text>
                <Text style={styles.summaryLabel}>Sessions</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryNum, { color: theme.primary }]}>
                  {sessions.reduce((acc, s) => acc + s.durationMinutes, 0)}
                </Text>
                <Text style={styles.summaryLabel}>Total min</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryNum, { color: theme.primary }]}>
                  {Math.round(sessions.reduce((acc, s) => acc + s.durationMinutes, 0) / sessions.length)}
                </Text>
                <Text style={styles.summaryLabel}>Avg min</Text>
              </View>
            </View>

            {groups.map((group) => (
              <View key={group.label} style={styles.group}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                <View style={styles.groupCard}>
                  {group.items.map((session, idx) => (
                    <PressableScale
                      key={session.id}
                      onPress={() => router.push(`/(member)/workout-history/${session.id}`)}
                      style={[styles.sessionRow, idx > 0 && styles.sessionRowBorder]}
                      accessibilityRole="button"
                      accessibilityLabel={`${session.workoutType}, ${formatSessionTime(session.startedAt)}, ${session.durationMinutes} minutes`}
                      accessibilityHint="Opens the session"
                    >
                      <View
                        style={[
                          styles.typeIconBubble,
                          { backgroundColor: workoutTypeColor(session.workoutType) + '22' },
                        ]}
                      >
                        <Ionicons
                          name={workoutTypeIcon(session.workoutType)}
                          size={18}
                          color={workoutTypeColor(session.workoutType)}
                        />
                      </View>

                      <View style={styles.sessionMeta}>
                        <Text style={styles.sessionType}>{session.workoutType}</Text>
                        <Text style={styles.sessionTime}>
                          {formatSessionTime(session.startedAt)} — {formatSessionTime(session.endedAt)}
                        </Text>
                      </View>

                      <View style={styles.sessionRight}>
                        <Text style={[styles.sessionDuration, { color: theme.primary }]}>
                          {session.durationMinutes} min
                        </Text>
                        {session.caloriesBurned != null && (
                          <Text style={styles.sessionCalories}>
                            {session.caloriesBurned} kcal
                          </Text>
                        )}
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={C.textMuted} />
                    </PressableScale>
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
                  <ActivityIndicator color={theme.primary} size="small" />
                ) : (
                  <Text style={[styles.loadMoreText, { color: theme.primary }]}>Load more</Text>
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
