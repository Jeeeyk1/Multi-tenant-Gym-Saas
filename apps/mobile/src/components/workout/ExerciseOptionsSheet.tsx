import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { REST_PRESETS_SECONDS } from '../../constants/routine-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { formatRest, spokenRest } from '../../lib/exercise-format';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { PressableScale, Sheet } from '../ui';
import type { ActiveExercise } from './active-workout';

interface ExerciseOptionsSheetProps {
  /** The exercise whose options are open; null closes the sheet. */
  exercise: ActiveExercise | null;
  onClose: () => void;
  onToggleMode: (exercise: ActiveExercise) => void;
  onToggleWeight: (exercise: ActiveExercise) => void;
  onRemove: (exercise: ActiveExercise) => void;
  /** Takes effect from the next rest. */
  onChangeRest: (exercise: ActiveExercise, restSeconds: number) => void;
}

/** Per-exercise options in the active workout. A sheet rather than an alert: Android alerts hold three buttons. */
export function ExerciseOptionsSheet({
  exercise,
  onClose,
  onToggleMode,
  onToggleWeight,
  onRemove,
  onChangeRest,
}: ExerciseOptionsSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;

  const option = (
    icon: React.ComponentProps<typeof Ionicons>['name'],
    label: string,
    onPress: () => void,
    destructive = false,
  ) => (
    <PressableScale
      onPress={() => {
        onClose();
        onPress();
      }}
      style={[styles.option, { backgroundColor: C.background }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={destructive ? C.error : theme.primary} />
      <Text style={[styles.optionText, { color: destructive ? C.error : C.text }]}>{label}</Text>
    </PressableScale>
  );

  return (
    <Sheet visible={exercise !== null} onClose={onClose} title={exercise?.exercise.name}>
      {exercise ? (
        <View style={styles.list}>
          <Text variant="label" style={{ color: C.textMuted }}>
            Rest between sets
          </Text>
          <View style={styles.presets}>
            {REST_PRESETS_SECONDS.map((seconds) => {
              const selected = seconds === exercise.restSeconds;
              return (
                <PressableScale
                  key={seconds}
                  onPress={() => {
                    haptic.tap();
                    onChangeRest(exercise, seconds);
                  }}
                  style={[
                    styles.preset,
                    { borderColor: selected ? theme.primary : C.border },
                    selected && { backgroundColor: theme.primary },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={spokenRest(seconds)}
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.presetText, { color: selected ? theme.onPrimary : C.text }]}>
                    {formatRest(seconds)}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
          {option(
            exercise.mode === 'time' ? 'repeat-outline' : 'stopwatch-outline',
            exercise.mode === 'time' ? 'Log reps instead of time' : 'Log time instead of reps',
            () => onToggleMode(exercise),
          )}
          {option(
            'barbell-outline',
            exercise.usesWeight ? 'Remove the weight column' : 'Add a weight column',
            () => onToggleWeight(exercise),
          )}
          {option('trash-outline', 'Remove exercise', () => onRemove(exercise), true)}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.sm },
  preset: {
    minWidth: 56,
    height: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: { fontSize: 14, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    minHeight: 52,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  optionText: { fontSize: 15, ...FONT.semibold },
});
