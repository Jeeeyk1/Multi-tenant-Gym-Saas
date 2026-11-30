import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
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
}

/** Per-exercise options in the active workout. A sheet rather than an alert: Android alerts hold three buttons. */
export function ExerciseOptionsSheet({ exercise, onClose, onToggleMode, onToggleWeight, onRemove }: ExerciseOptionsSheetProps) {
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
