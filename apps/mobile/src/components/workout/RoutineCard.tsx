import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { routineSummary } from '../../lib/exercise-format';
import { Text } from '../Text';
import { PressableScale } from '../ui';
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
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const summary = routineSummary(routine);

  return (
    <PressableScale
      onPress={onPress}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${routine.name}, ${summary}`}
      accessibilityHint="Opens the workout to edit it"
      // The card is one element for screen readers, so its Start button is offered as an action.
      accessibilityActions={onStart ? [{ name: 'start', label: 'Start workout' }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'start' && !startDisabled) onStart?.();
      }}
    >
      <View style={[styles.icon, { backgroundColor: theme.primaryMuted }]}>
        <Ionicons name="barbell" size={20} color={theme.primary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {routine.name}
        </Text>
        <Text variant="caption" style={styles.summary} numberOfLines={1}>
          {summary}
        </Text>
      </View>
      {onStart ? (
        <PressableScale
          onPress={onStart}
          disabled={startDisabled}
          style={[styles.start, { backgroundColor: theme.primary }, startDisabled && styles.dimmed]}
          accessibilityRole="button"
          accessibilityLabel={`Start ${routine.name}`}
        >
          <Ionicons name="play" size={18} color={theme.onPrimary} />
        </PressableScale>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
      )}
    </PressableScale>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: SPACING.md,
      paddingVertical: 14,
    },
    icon: { width: 40, height: 40, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0 },
    name: { fontSize: 15, color: C.text, ...FONT.semibold },
    summary: { color: C.textSecondary, marginTop: 2 },
    start: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    dimmed: { opacity: 0.5 },
  });
}
