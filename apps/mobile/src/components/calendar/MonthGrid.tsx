import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { WEEKDAY_LABELS, dayOfMonth, monthWeeks, spokenDate, weekMonday } from '../../lib/calendar-dates';
import type { DayMark, DayTone } from '../../lib/progress-calendar';
import { Text } from '../Text';
import { Icon, PressableScale, Skeleton } from '../ui';

interface MonthGridProps {
  month: string;
  /** Today in the gym's timezone (YYYY-MM-DD); highlighted, and later days can't be opened. */
  today: string | undefined;
  marks: Map<string, DayMark>;
  /** A day to point out, e.g. the one tapped on Home's week card. */
  selected?: string;
  /** Called for a day that has something on it. */
  onPressDay: (date: string) => void;
  /** Weeks (by Monday) drawn as a shaded band, e.g. deload weeks; `label` is read with each of their days. */
  bandedWeeks?: { mondays: ReadonlySet<string>; label: string };
}

/** A month as Monday-first weeks. Days with nothing logged stay plain, never "missed". */
export function MonthGrid({ month, today, marks, selected, onPressDay, bandedWeeks }: MonthGridProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const weeks = useMemo(() => monthWeeks(month), [month]);

  return (
    <View style={styles.grid}>
      <WeekdayRow styles={styles} />
      {weeks.map((week, w) => {
        const monday = weekMonday(week);
        const banded = Boolean(bandedWeeks && monday && bandedWeeks.mondays.has(monday));
        return (
          <View key={w} style={[styles.week, banded && [styles.band, { backgroundColor: theme.colors.surfaceAlt }]]}>
            {week.map((date, d) =>
              date ? (
                <DayCell
                  key={date}
                  date={date}
                  mark={marks.get(date)}
                  isToday={date === today}
                  isSelected={date === selected}
                  isFuture={today !== undefined && date > today}
                  weekLabel={banded ? bandedWeeks?.label : undefined}
                  onPress={onPressDay}
                  styles={styles}
                />
              ) : (
                <View key={`empty-${d}`} style={styles.cell} />
              ),
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Placeholder with the grid's shape while a month loads. */
export function MonthGridSkeleton() {
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={styles.grid}>
      <WeekdayRow styles={styles} />
      {Array.from({ length: 5 }, (_, w) => (
        <View key={w} style={styles.week}>
          {WEEKDAY_LABELS.map((label) => (
            <View key={label} style={styles.cell}>
              <Skeleton height={36} width={36} radius={RADIUS.lg} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function WeekdayRow({ styles }: { styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {WEEKDAY_LABELS.map((label) => (
        <Text key={label} variant="caption" style={styles.weekday}>
          {label.charAt(0)}
        </Text>
      ))}
    </View>
  );
}

interface DayCellProps {
  date: string;
  mark: DayMark | undefined;
  isToday: boolean;
  isSelected: boolean;
  isFuture: boolean;
  /** Said after the day's own label, e.g. "deload week". */
  weekLabel?: string;
  onPress: (date: string) => void;
  styles: ReturnType<typeof makeStyles>;
}

function DayCell({ date, mark, isToday, isSelected, isFuture, weekLabel, onPress, styles }: DayCellProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  // Toned days get a 1 pt edge in their colour, so the tint still reads on dark mode and for pale gym colours.
  const tones: Record<DayTone, { bg: string; fg: string; edge: string | null }> = {
    good: { bg: C.successBg, fg: C.success, edge: C.success },
    almost: { bg: C.warningBg, fg: C.warning, edge: C.warning },
    off: { bg: C.errorBg, fg: C.error, edge: C.error },
    neutral: { bg: C.surface, fg: C.text, edge: null },
    active: { bg: theme.primaryMuted, fg: C.text, edge: theme.accentText },
  };
  const tone = mark ? tones[mark.tone] : null;
  const label = [spokenDate(date), isToday ? 'today' : null, mark?.label ?? null, weekLabel ?? null]
    .filter(Boolean)
    .join(', ');

  const body = (
    <View
      style={[
        styles.day,
        tone && { backgroundColor: tone.bg, borderColor: tone.edge ?? undefined, borderWidth: tone.edge ? 1 : 0 },
        // The day opened from Home's This week card; after the tone so its outline wins.
        isSelected && { borderColor: C.textSecondary, borderWidth: 2 },
        isToday && { borderColor: theme.primary, borderWidth: 2 },
        isFuture && styles.future,
      ]}
    >
      <Text style={[styles.dayNumber, { color: tone?.fg ?? C.textSecondary }]}>{dayOfMonth(date)}</Text>
      {mark?.marker === 'dot' ? <View style={[styles.dot, { backgroundColor: C.textSecondary }]} /> : null}
      {mark?.marker === 'improved' ? <Icon name="trending-up" size={16} color={theme.accentText} /> : null}
    </View>
  );

  if (!mark || isFuture) {
    return (
      <View style={styles.cell} accessible accessibilityLabel={label} accessibilityState={{ selected: isSelected }}>
        {body}
      </View>
    );
  }
  return (
    <PressableScale
      style={styles.cell}
      onPress={() => onPress(date)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
    >
      {body}
    </PressableScale>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    grid: { gap: SPACING.xs },
    week: { flexDirection: 'row' },
    band: { borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border },
    weekday: { flex: 1, textAlign: 'center', color: C.textMuted, ...FONT.semibold },
    cell: { flex: 1, aspectRatio: 1, maxHeight: 56, alignItems: 'center', justifyContent: 'center', padding: 2 },
    day: {
      width: '100%',
      height: '100%',
      minHeight: 40,
      borderRadius: RADIUS.lg,
      borderWidth: 0,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 1,
    },
    future: { opacity: 0.35 },
    dayNumber: { fontSize: 14, ...FONT.semibold, fontVariant: ['tabular-nums'] },
    dot: { width: 6, height: 6, borderRadius: 3 },
  });
}
