import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { useNutritionCalendar } from '../../hooks/fitness-plan';
import { useWorkoutCalendar } from '../../hooks/workouts';
import { monthOf, spokenWeekday, weekOf, WEEKDAY_LABELS } from '../../lib/calendar-dates';
import { dayKey } from '../../lib/day-streak';
import { NutritionDayStatus } from '../../constants/enums';
import { RADIUS, SPACING } from '../../constants/theme';
import type { NutritionCalendarDay, WorkoutCalendarDay } from '../../types';
import { Icon, PressableScale, Skeleton } from '../ui';
import { useIsLargeText } from '../../hooks/large-text';

/** On-target days a week that count toward the nutrition badges (the API's badges/domain/streaks.ts). */
const WEEKLY_ON_TARGET_GOAL = 5;
const DAY_SIZE = 44;
const RING_SIZE = 24;
const TRAINED_DOT_SIZE = 6;

type CalendarTab = 'nutrition' | 'workouts';
type NutritionLook = 'onTarget' | 'almost' | 'logged' | 'none';

interface WeekDay {
  date: string;
  nutrition: NutritionLook;
  trained: boolean;
  beatLastTime: boolean;
}

// Home keeps to three looks; off-target and unjudged days read as "logged" and the calendar shows the detail.
function nutritionLook(day: NutritionCalendarDay | undefined): NutritionLook {
  if (!day) return 'none';
  if (day.status === NutritionDayStatus.ON_TARGET) return 'onTarget';
  if (day.status === NutritionDayStatus.ALMOST) return 'almost';
  return 'logged';
}

const SPOKEN_NUTRITION: Record<NutritionLook, string> = {
  onTarget: 'on target',
  almost: 'almost on target',
  logged: 'meals logged',
  none: 'no meals logged',
};

/**
 * This week's calendar data, Monday to Sunday in the gym's timezone. A week that spans two months reads both
 * months' calendars (the same queries the progress calendar uses, so they share the cache).
 */
function useThisWeek() {
  // The device's date until a response gives the gym's; kept in state so the week doesn't flip between the two.
  const [gymToday, setGymToday] = useState<string | null>(null);
  const today = gymToday ?? dayKey(new Date());
  const dates = useMemo(() => weekOf(today), [today]);
  const firstMonth = monthOf(dates[0]);
  const lastMonth = monthOf(dates[dates.length - 1]);
  const spansTwoMonths = firstMonth !== lastMonth;

  const nutritionFirst = useNutritionCalendar(firstMonth);
  const nutritionLast = useNutritionCalendar(lastMonth, spansTwoMonths);
  const workoutFirst = useWorkoutCalendar(firstMonth);
  const workoutLast = useWorkoutCalendar(lastMonth, spansTwoMonths);
  const queries = [nutritionFirst, nutritionLast, workoutFirst, workoutLast];

  const responseToday = nutritionFirst.data?.today ?? workoutFirst.data?.today;
  if (responseToday && responseToday !== gymToday) setGymToday(responseToday);

  const week = useMemo(() => {
    const nutrition = new Map<string, NutritionCalendarDay>();
    const workouts = new Map<string, WorkoutCalendarDay>();
    const nutritionMonths = spansTwoMonths ? [nutritionFirst.data, nutritionLast.data] : [nutritionFirst.data];
    const workoutMonths = spansTwoMonths ? [workoutFirst.data, workoutLast.data] : [workoutFirst.data];
    nutritionMonths.forEach((m) => m?.days.forEach((d) => nutrition.set(d.date, d)));
    workoutMonths.forEach((m) => m?.days.forEach((d) => workouts.set(d.date, d)));
    const days: WeekDay[] = dates.map((date) => {
      const workout = workouts.get(date);
      return {
        date,
        nutrition: nutritionLook(nutrition.get(date)),
        trained: (workout?.sessions ?? 0) > 0,
        beatLastTime: (workout?.improvedExercises ?? 0) > 0,
      };
    });
    const sessions = dates.reduce((n, date) => n + (workouts.get(date)?.sessions ?? 0), 0);
    // Every month's response carries the same current streak; the later month is the fresher one.
    const overloadStreak = (workoutLast.data ?? workoutFirst.data)?.overloadWeekStreak ?? 0;
    return { days, sessions, overloadStreak };
  }, [dates, spansTwoMonths, nutritionFirst.data, nutritionLast.data, workoutFirst.data, workoutLast.data]);

  return {
    today,
    ...week,
    isLoading: queries.some((q) => q.isLoading),
    isError: queries.some((q) => q.isError && !q.data),
    retry: () => queries.filter((q) => q.isError).forEach((q) => q.refetch()),
  };
}

function summaryLine(onTarget: number, sessions: number, overloadStreak: number): string {
  const parts: string[] = [];
  if (onTarget === 0 && sessions === 0) {
    parts.push('Nothing logged yet');
  } else {
    parts.push(
      onTarget >= WEEKLY_ON_TARGET_GOAL
        ? `${onTarget} on-target days, goal met`
        : `${onTarget} of ${WEEKLY_ON_TARGET_GOAL} on-target days`,
      `${sessions} ${sessions === 1 ? 'workout' : 'workouts'}`,
    );
  }
  // A streak carries over from earlier weeks, so it shows even before anything is logged this week.
  if (overloadStreak >= 1) parts.push(`overload streak ${overloadStreak} ${overloadStreak === 1 ? 'week' : 'weeks'}`);
  return parts.join(' · ');
}

/** This week at a glance on Home: nutrition and training per day, opening the progress calendar. */
export function WeekCard() {
  const router = useRouter();
  const { theme } = useTheme();
  const C = theme.colors;
  const week = useThisWeek();

  const openCalendar = (tab: CalendarTab, date?: string) =>
    router.push({ pathname: '/(member)/calendar', params: date ? { tab, date } : { tab } });
  const trainedToday = week.days.some((d) => d.date === week.today && d.trained);
  const openCard = () => openCalendar(trainedToday ? 'workouts' : 'nutrition');

  const cardStyle = [styles.card, { backgroundColor: C.surface, borderColor: C.border }];

  if (week.isLoading) {
    return (
      <View style={cardStyle} accessible accessibilityLabel="Loading this week">
        <Skeleton height={DAY_SIZE} />
        <Skeleton height={18} width="70%" />
      </View>
    );
  }

  if (week.isError) {
    return (
      <View style={[cardStyle, styles.errorRow]}>
        <Text variant="label" style={{ color: C.textSecondary, flex: 1 }}>
          Couldn&apos;t load this week
        </Text>
        <Pressable onPress={week.retry} accessibilityRole="button" accessibilityLabel="Try again" style={styles.retry}>
          <Text variant="label" style={{ color: theme.accentText }}>
            Try again
          </Text>
        </Pressable>
      </View>
    );
  }

  const onTarget = week.days.filter((d) => d.nutrition === 'onTarget').length;
  const summary = summaryLine(onTarget, week.sessions, week.overloadStreak);

  // The whole card opens the calendar on touch. The outer pressable isn't an accessibility element, so screen
  // readers reach each day on its own, and the summary row carries the card's label and action.
  return (
    <PressableScale onPress={openCard} accessible={false} style={cardStyle}>
      <View style={styles.days}>
        {week.days.map((day, i) => (
          <DayColumn
            key={day.date}
            day={day}
            letter={WEEKDAY_LABELS[i].charAt(0)}
            isToday={day.date === week.today}
            isFuture={day.date > week.today}
            onPress={() => openCalendar(day.trained ? 'workouts' : 'nutrition', day.date)}
          />
        ))}
      </View>

      <Pressable
        onPress={openCard}
        accessibilityRole="button"
        accessibilityLabel={`This week, ${summary}`}
        accessibilityHint="Opens the progress calendar"
        style={styles.summaryRow}
      >
        <Text variant="label" style={styles.summary}>
          <Text variant="label" style={{ color: C.text, fontFamily: 'Inter_600SemiBold' }}>
            This week
          </Text>
          <Text variant="label" style={{ color: C.textSecondary }}>
            {` · ${summary}`}
          </Text>
        </Text>
        <Icon name="chevron-forward" size={16} color={C.textMuted} />
      </Pressable>
    </PressableScale>
  );
}

function DayColumn({
  day,
  letter,
  isToday,
  isFuture,
  onPress,
}: {
  day: WeekDay;
  letter: string;
  isToday: boolean;
  isFuture: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const largeText = useIsLargeText();
  const ringColor: Record<NutritionLook, string> = {
    onTarget: C.success,
    almost: C.warning,
    logged: C.textMuted,
    none: C.border,
  };
  const label = [
    spokenWeekday(day.date),
    isToday ? 'today' : null,
    isFuture ? null : SPOKEN_NUTRITION[day.nutrition],
    day.trained ? 'trained' : null,
    day.beatLastTime ? 'beat last time' : null,
  ]
    .filter(Boolean)
    .join(', ');

  const letterText = (
    <Text
      variant="caption"
      style={{ color: isToday ? theme.accentText : C.textSecondary, fontFamily: isToday ? 'Inter_600SemiBold' : undefined }}
    >
      {letter}
    </Text>
  );
  // At the accessibility sizes the letter no longer fits inside the ring, so it sits above it.
  const body = (
    <>
      {largeText && letterText}
      <View style={[styles.ring, { borderColor: ringColor[day.nutrition] }]}>{!largeText && letterText}</View>
      <View style={styles.marks}>
        {day.trained ? <View style={[styles.trainedDot, { backgroundColor: theme.accentText }]} /> : null}
        {day.beatLastTime ? <Icon name="trending-up" size={16} color={C.success} /> : null}
      </View>
    </>
  );
  const dayStyle = largeText ? styles.dayLarge : styles.day;

  if (isFuture) {
    return (
      <View style={[dayStyle, styles.future]} accessible accessibilityLabel={label}>
        {body}
      </View>
    );
  }
  return (
    <PressableScale style={dayStyle} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + SPACING.xs,
    gap: SPACING.xs,
    marginBottom: SPACING.md,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, minHeight: 24 },
  summary: { flex: 1 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: DAY_SIZE, height: DAY_SIZE, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayLarge: { flex: 1, minWidth: DAY_SIZE, minHeight: DAY_SIZE, alignItems: 'center', justifyContent: 'center', gap: 2 },
  future: { opacity: 0.35 },
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marks: { height: 16, flexDirection: 'row', alignItems: 'center', gap: 2 },
  trainedDot: { width: TRAINED_DOT_SIZE, height: TRAINED_DOT_SIZE, borderRadius: TRAINED_DOT_SIZE / 2 },
  errorRow: { flexDirection: 'row', alignItems: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.sm },
});
