import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { useNutritionCalendar } from '../../hooks/fitness-plan';
import { useWorkoutCalendar } from '../../hooks/workouts';
import { isIsoDate, monthLabel, monthOf, shiftMonth } from '../../lib/calendar-dates';
import { nutritionMarks, nutritionSummary, workoutMarks, workoutSummary } from '../../lib/progress-calendar';
import { usePullToRefresh } from '../../lib/use-pull-to-refresh';
import { dayKey } from '../../lib/day-streak';
import { Text } from '../../components/Text';
import { EmptyState, Icon, PressableScale, ScreenHeader } from '../../components/ui';
import { DaySessionsSheet } from '../../components/calendar/DaySessionsSheet';
import { MonthGrid, MonthGridSkeleton } from '../../components/calendar/MonthGrid';

type Tab = 'nutrition' | 'workouts';
/** The nutrition screen's ?date value for "today" (it treats anything that isn't a date as today). */
const NUTRITION_TODAY_PARAM = 'today';
const TABS: { id: Tab; label: string }[] = [
  { id: 'nutrition', label: 'Nutrition' },
  { id: 'workouts', label: 'Workouts' },
];

/**
 * Progress calendar: logged nutrition days coloured by how they went, and training days. Days with nothing logged
 * stay plain. Opened from Train (?tab=workouts), the nutrition screen (?tab=nutrition&from=nutrition) and Home's
 * week card (?tab=…&date=YYYY-MM-DD, which opens on that day's month with the day outlined).
 */
export default function CalendarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const params = useLocalSearchParams<{ tab?: string; from?: string; date?: string }>();
  const selectedDate = isIsoDate(params.date) ? params.date : undefined;
  const [tab, setTab] = useState<Tab>(params.tab === 'workouts' ? 'workouts' : 'nutrition');

  // Today in the gym's timezone comes with each calendar response. The first request uses this device's month;
  // if the gym is already in another month, the response's `today` moves the calendar there.
  const [deviceMonth] = useState(() => monthOf(dayKey(new Date())));
  const [today, setToday] = useState<string | undefined>(undefined);
  const currentMonth = today ? monthOf(today) : deviceMonth;
  const [pickedMonth, setPickedMonth] = useState<string | null>(selectedDate ? monthOf(selectedDate) : null);
  const month = pickedMonth ?? currentMonth;
  const isCurrentMonth = !today || month >= currentMonth;
  const [dayOpen, setDayOpen] = useState<string | null>(null);

  // Only the open tab fetches.
  const nutritionQ = useNutritionCalendar(month, tab === 'nutrition');
  const workoutQ = useWorkoutCalendar(month, tab === 'workouts');
  const activeQ = tab === 'nutrition' ? nutritionQ : workoutQ;
  const responseToday = activeQ.data?.today;
  if (responseToday && responseToday !== today) setToday(responseToday);
  const { refreshing, onRefresh } = usePullToRefresh(() => activeQ.refetch());

  const nutritionDays = useMemo(() => nutritionQ.data?.days ?? [], [nutritionQ.data]);
  const workoutDays = useMemo(() => workoutQ.data?.days ?? [], [workoutQ.data]);
  const deloadMondays = useMemo(() => new Set(workoutQ.data?.deloadWeeks ?? []), [workoutQ.data]);
  const marks = useMemo(
    () => (tab === 'nutrition' ? nutritionMarks(nutritionDays) : workoutMarks(workoutDays)),
    [tab, nutritionDays, workoutDays],
  );

  const goMonth = (delta: number) => {
    const next = shiftMonth(month, delta);
    setPickedMonth(next >= currentMonth ? null : next);
  };

  // Today opens the nutrition screen without a date (it already has today's data). Coming from the nutrition
  // screen, go back to it with the day instead of stacking another one.
  const openDay = (date: string) => {
    if (tab === 'workouts') {
      setDayOpen(date);
      return;
    }
    const dayParam = date === today ? NUTRITION_TODAY_PARAM : date;
    if (params.from === 'nutrition') {
      router.dismissTo({ pathname: '/(member)/nutrition', params: { date: dayParam } });
    } else {
      router.push({
        pathname: '/(member)/nutrition',
        params: date === today ? { from: 'calendar' } : { date, from: 'calendar' },
      });
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Progress calendar" onBack={() => router.back()} />

      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((t) => {
          const selected = t.id === tab;
          return (
            <PressableScale
              key={t.id}
              onPress={() => setTab(t.id)}
              style={[styles.tab, selected && { backgroundColor: C.surface, borderColor: C.border }]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t.label}
            >
              <Text style={[styles.tabText, { color: selected ? C.text : C.textMuted }]}>{t.label}</Text>
            </PressableScale>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.xl }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accentText} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.monthRow}>
          <PressableScale
            onPress={() => goMonth(-1)}
            style={styles.monthButton}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
          >
            <Icon name="chevron-back" size={24} color={C.text} />
          </PressableScale>
          <Text variant="h3" style={{ color: C.text }} accessibilityRole="header">
            {monthLabel(month)}
          </Text>
          <PressableScale
            onPress={() => goMonth(1)}
            disabled={isCurrentMonth}
            style={[styles.monthButton, isCurrentMonth && styles.dimmed]}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: isCurrentMonth }}
          >
            <Icon name="chevron-forward" size={24} color={C.text} />
          </PressableScale>
        </View>

        <View style={styles.card}>
          {activeQ.isLoading || (!today && !activeQ.isError) ? (
            <MonthGridSkeleton />
          ) : activeQ.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              tone="error"
              title="Couldn't load this month"
              message="Check your connection and try again."
              action={{ label: 'Try again', onPress: () => activeQ.refetch() }}
            />
          ) : (
            <Animated.View key={`${tab}-${month}`} entering={FadeIn.duration(180)}>
              <MonthGrid
                month={month}
                today={today}
                marks={marks}
                selected={selectedDate}
                onPressDay={openDay}
                bandedWeeks={tab === 'workouts' ? { mondays: deloadMondays, label: 'deload week' } : undefined}
              />
            </Animated.View>
          )}
        </View>

        {!activeQ.isLoading && !activeQ.isError && today ? (
          tab === 'nutrition' ? (
            <NutritionFooter days={nutritionDays} styles={styles} />
          ) : (
            <WorkoutFooter days={workoutDays} hasDeload={deloadMondays.size > 0} styles={styles} />
          )
        ) : null}
      </ScrollView>

      <DaySessionsSheet
        day={workoutDays.find((d) => d.date === dayOpen) ?? null}
        onClose={() => setDayOpen(null)}
        onOpenSession={(id) => {
          setDayOpen(null);
          router.push(`/(member)/workout-history/${id}`);
        }}
      />
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

function Swatch({ color, border, label, styles }: { color: string; border?: string; label: string; styles: Styles }) {
  const { theme } = useTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: color, borderColor: border ?? color }]} />
      <Text variant="caption" style={{ color: theme.colors.textSecondary }}>
        {label}
      </Text>
    </View>
  );
}

function NutritionFooter({ days, styles }: { days: Parameters<typeof nutritionSummary>[0]; styles: Styles }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const { logged, onTarget } = nutritionSummary(days);
  return (
    <View style={styles.footer}>
      <Text variant="bodyMed" style={{ color: C.text }}>
        {logged === 0 ? 'No meals logged this month' : `On target ${onTarget} of ${logged} logged ${logged === 1 ? 'day' : 'days'}`}
      </Text>
      <View style={styles.legend} accessible accessibilityLabel="Legend: on target, almost, off target, logged without a target">
        <Swatch color={C.successBg} border={C.success} label="On target" styles={styles} />
        <Swatch color={C.warningBg} border={C.warning} label="Almost" styles={styles} />
        <Swatch color={C.errorBg} border={C.error} label="Off target" styles={styles} />
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: C.textSecondary }]} />
          <Text variant="caption" style={{ color: C.textSecondary }}>
            Logged, no target
          </Text>
        </View>
      </View>
    </View>
  );
}

function WorkoutFooter({
  days,
  hasDeload,
  styles,
}: {
  days: Parameters<typeof workoutSummary>[0];
  /** The shown month has a deload week, so its band gets a legend entry. */
  hasDeload: boolean;
  styles: Styles;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const { sessions, minutes } = workoutSummary(days);
  return (
    <View style={styles.footer}>
      <Text variant="bodyMed" style={{ color: C.text }}>
        {sessions === 0
          ? 'No workouts this month'
          : `${sessions} ${sessions === 1 ? 'workout' : 'workouts'} · ${minutes} min`}
      </Text>
      <View
        style={styles.legend}
        accessible
        accessibilityLabel={`Legend: trained, ${hasDeload ? 'deload week, ' : ''}beat last time`}
      >
        <Swatch color={theme.primaryMuted} border={theme.accentText} label="Trained" styles={styles} />
        {/* Same fill as the deload band; the legend sits on the page, not the card, so it needs a stronger edge to show. */}
        {hasDeload ? <Swatch color={C.surfaceAlt} border={C.textMuted} label="Deload week" styles={styles} /> : null}
        <View style={styles.legendItem}>
          <Icon name="trending-up" size={16} color={theme.accentText} />
          <Text variant="caption" style={{ color: C.textSecondary }}>
            Beat last time
          </Text>
        </View>
      </View>
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    tabs: {
      flexDirection: 'row',
      gap: SPACING.xs,
      marginHorizontal: SPACING.md,
      marginBottom: SPACING.md,
      padding: SPACING.xs,
      borderRadius: RADIUS.xl,
      backgroundColor: C.border,
    },
    tab: {
      flex: 1,
      minHeight: 40,
      paddingVertical: SPACING.xs,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabText: { fontSize: 14, ...FONT.semibold },
    content: { paddingHorizontal: SPACING.md, gap: SPACING.md },
    monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    monthButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    dimmed: { opacity: 0.3 },
    card: {
      padding: SPACING.sm,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    footer: { gap: SPACING.sm },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
    swatch: { width: 16, height: 16, borderRadius: 4, borderWidth: 1 },
    legendDot: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 4 },
  });
}
