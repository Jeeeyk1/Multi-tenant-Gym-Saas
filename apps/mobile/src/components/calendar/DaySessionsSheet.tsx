import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { workoutTypeColor, workoutTypeIcon } from '../../constants/workout-types';
import { spokenDate } from '../../lib/calendar-dates';
import { formatLocalTime, spokenMinutes } from '../../lib/session-dates';
import { Text } from '../Text';
import { PressableScale, Sheet } from '../ui';
import type { WorkoutCalendarDay } from '../../types';

interface DaySessionsSheetProps {
  /** The calendar day to list; null closes the sheet. */
  day: WorkoutCalendarDay | null;
  onClose: () => void;
  onOpenSession: (sessionId: string) => void;
}

/** The sessions on one calendar day (from the calendar response); each opens its detail. */
export function DaySessionsSheet({ day, onClose, onOpenSession }: DaySessionsSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;

  return (
    <Sheet visible={day !== null} onClose={onClose} title={day ? spokenDate(day.date) : undefined}>
      <View style={styles.list}>
        {(day?.sessionList ?? []).map((session) => {
          const color = workoutTypeColor(session.workoutType);
          return (
            <PressableScale
              key={session.id}
              onPress={() => onOpenSession(session.id)}
              style={[styles.row, { backgroundColor: C.background }]}
              accessibilityRole="button"
              accessibilityLabel={`${session.workoutType}, ${formatLocalTime(session.localTime)}, ${spokenMinutes(session.durationMinutes)}`}
              accessibilityHint="Opens the session"
            >
              <View style={[styles.icon, { backgroundColor: color + '22' }]}>
                <Ionicons name={workoutTypeIcon(session.workoutType)} size={18} color={color} />
              </View>
              <View style={styles.body}>
                <Text style={[styles.title, { color: C.text }]}>{session.workoutType}</Text>
                <Text variant="caption" style={{ color: C.textSecondary }}>
                  {`${formatLocalTime(session.localTime)} · ${session.durationMinutes} min`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={C.textMuted} />
            </PressableScale>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    minHeight: 60,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.xl,
  },
  icon: { width: 40, height: 40, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, ...FONT.semibold },
});
