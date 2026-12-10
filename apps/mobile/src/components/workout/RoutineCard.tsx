import React from 'react';
import { StyleSheet } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { routineSummary } from '../../lib/exercise-format';
import { Icon, ListRow, PressableScale } from '../ui';
import type { WorkoutRoutine } from '../../types';

interface RoutineCardProps {
  routine: WorkoutRoutine;
  onPress: () => void;
  /** Shows a Start button in place of the chevron. */
  onStart?: () => void;
  /** Start shown but unavailable, e.g. until a stored workout has been read. */
  startDisabled?: boolean;
}

/** A saved workout in a list: name and what it trains. Opens the builder. */
export function RoutineCard({ routine, onPress, onStart, startDisabled = false }: RoutineCardProps) {
  const { theme } = useTheme();
  const summary = routineSummary(routine);

  return (
    <ListRow
      card
      icon="barbell"
      title={routine.name}
      subtitle={summary}
      onPress={onPress}
      accessibilityLabel={`${routine.name}, ${summary}`}
      accessibilityHint="Opens the workout to edit it"
      // The card is one element for screen readers, so its Start button is offered as an action.
      accessibilityActions={onStart ? [{ name: 'start', label: 'Start workout' }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'start' && !startDisabled) onStart?.();
      }}
      chevron={!onStart}
      trailing={
        onStart ? (
          <PressableScale
            onPress={onStart}
            disabled={startDisabled}
            style={[styles.start, { backgroundColor: theme.primary }, startDisabled && styles.dimmed]}
            accessibilityRole="button"
            accessibilityLabel={`Start ${routine.name}`}
          >
            <Icon name="play" size={20} color={theme.onPrimary} />
          </PressableScale>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  start: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.5 },
});
