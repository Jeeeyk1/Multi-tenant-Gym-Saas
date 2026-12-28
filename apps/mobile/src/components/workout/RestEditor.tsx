import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { REST_PRESETS_SECONDS, ROUTINE_LIMITS } from '../../constants/routine-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { formatRest, spokenRest } from '../../lib/exercise-format';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { PressableScale } from '../ui';
import { Stepper } from './Stepper';

const REST_STEP_SECONDS = 15;

interface RestEditorProps {
  restSeconds: number;
  onChange: (restSeconds: number) => void;
}

/**
 * Rest between sets: presets (including No rest), the current value as its own selected chip when it isn't a
 * preset, and a ±15 s stepper. Used in the routine builder and during a workout.
 */
export function RestEditor({ restSeconds, onChange }: RestEditorProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const isPreset = (REST_PRESETS_SECONDS as readonly number[]).includes(restSeconds);
  const chips = isPreset ? [...REST_PRESETS_SECONDS] : [...REST_PRESETS_SECONDS, restSeconds].sort((a, b) => a - b);

  const set = (seconds: number) => {
    haptic.tap();
    onChange(Math.min(ROUTINE_LIMITS.maxRestSeconds, Math.max(0, seconds)));
  };

  return (
    <View style={styles.wrap}>
      <Text variant="label" style={{ color: C.textMuted }}>
        Rest between sets
      </Text>
      <View style={styles.chips}>
        {chips.map((seconds) => {
          const selected = seconds === restSeconds;
          return (
            <PressableScale
              key={seconds}
              onPress={() => set(seconds)}
              style={[styles.chip, selected && { backgroundColor: theme.primary, borderColor: theme.primary }]}
              accessibilityRole="button"
              accessibilityLabel={spokenRest(seconds)}
              accessibilityState={{ selected }}
            >
              <Text style={[styles.chipText, { color: selected ? theme.onPrimary : C.text }]}>{formatRest(seconds)}</Text>
            </PressableScale>
          );
        })}
      </View>
      <Stepper
        label="Rest between sets"
        value={formatRest(restSeconds)}
        spokenValue={spokenRest(restSeconds)}
        canDecrement={restSeconds > 0}
        canIncrement={restSeconds < ROUTINE_LIMITS.maxRestSeconds}
        onDecrement={() => set(restSeconds - REST_STEP_SECONDS)}
        onIncrement={() => set(restSeconds + REST_STEP_SECONDS)}
      />
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    wrap: { gap: SPACING.sm },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    chip: {
      minWidth: 56,
      minHeight: 44,
      paddingVertical: SPACING.xs,
      paddingHorizontal: SPACING.md,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipText: { fontSize: 14, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  });
}
