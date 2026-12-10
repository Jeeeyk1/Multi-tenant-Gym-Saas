import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { RADIUS, SPACING } from '../../constants/theme';
import { workoutTypeIcon } from '../../constants/workout-types';
import { spokenDate } from '../../lib/calendar-dates';
import { formatLocalTime, spokenMinutes } from '../../lib/session-dates';
import { ListRow, Sheet } from '../ui';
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

  return (
    <Sheet visible={day !== null} onClose={onClose} title={day ? spokenDate(day.date) : undefined}>
      <View style={styles.list}>
        {(day?.sessionList ?? []).map((session) => (
          <ListRow
            key={session.id}
            icon={workoutTypeIcon(session.workoutType)}
            title={session.workoutType}
            subtitle={`${formatLocalTime(session.localTime)} · ${session.durationMinutes} min`}
            onPress={() => onOpenSession(session.id)}
            style={[styles.row, { backgroundColor: theme.colors.background }]}
            accessibilityLabel={`${session.workoutType}, ${formatLocalTime(session.localTime)}, ${spokenMinutes(session.durationMinutes)}`}
            accessibilityHint="Opens the session"
          />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  row: { borderRadius: RADIUS.xl },
});
