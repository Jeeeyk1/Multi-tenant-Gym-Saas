import React, { useMemo } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { ROUTINE_LIMITS } from '../../constants/routine-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { formatRest, spokenRest } from '../../lib/exercise-format';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { Button, PressableScale, Sheet } from '../ui';
import type { RoutineDraftItem } from './routine-draft';

const REST_PRESETS = [30, 60, 90, 120, 180];
const REST_STEP_SECONDS = 15;

interface RoutineExerciseSettingsSheetProps {
  /** The exercise being edited; null closes the sheet. */
  item: RoutineDraftItem | null;
  onClose: () => void;
  onChangeRest: (key: string, restSeconds: number) => void;
  onChangeTargetSets: (key: string, targetSets: number | null) => void;
}

/** Rest time and optional target sets for one exercise in the builder. */
export function RoutineExerciseSettingsSheet({ item, onClose, onChangeRest, onChangeTargetSets }: RoutineExerciseSettingsSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const rest = item?.restSeconds ?? ROUTINE_LIMITS.defaultRestSeconds;
  const sets = item?.targetSets ?? null;

  const setRest = (seconds: number) => {
    if (!item) return;
    haptic.tap();
    onChangeRest(item.key, Math.min(ROUTINE_LIMITS.maxRestSeconds, Math.max(0, seconds)));
  };
  // Below one set means "no target"; the API takes 1–20 or nothing.
  const setSets = (next: number | null) => {
    if (!item) return;
    haptic.tap();
    onChangeTargetSets(item.key, next !== null && next < 1 ? null : next);
  };

  return (
    <Sheet visible={item !== null} onClose={onClose} title={item?.exercise?.name}>
      <View style={styles.section}>
        <Text variant="label" style={{ color: C.textMuted }}>
          Rest between sets
        </Text>
        <View style={styles.presets}>
          {REST_PRESETS.map((seconds) => {
            const selected = seconds === rest;
            return (
              <PressableScale
                key={seconds}
                onPress={() => setRest(seconds)}
                style={[styles.preset, selected && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                accessibilityRole="button"
                accessibilityLabel={spokenRest(seconds)}
                accessibilityState={{ selected }}
              >
                <Text style={[styles.presetText, { color: selected ? theme.onPrimary : C.text }]}>{formatRest(seconds)}</Text>
              </PressableScale>
            );
          })}
        </View>
        <Stepper
          label="Rest between sets"
          value={formatRest(rest)}
          spokenValue={spokenRest(rest)}
          canDecrement={rest > 0}
          canIncrement={rest < ROUTINE_LIMITS.maxRestSeconds}
          onDecrement={() => setRest(rest - REST_STEP_SECONDS)}
          onIncrement={() => setRest(rest + REST_STEP_SECONDS)}
        />
      </View>

      <View style={styles.section}>
        <Text variant="label" style={{ color: C.textMuted }}>
          Target sets (optional)
        </Text>
        <Stepper
          label="Target sets"
          value={sets === null ? 'No target' : `${sets} ${sets === 1 ? 'set' : 'sets'}`}
          spokenValue={sets === null ? 'No target' : `${sets}`}
          canDecrement={sets !== null}
          canIncrement={sets === null || sets < ROUTINE_LIMITS.maxTargetSets}
          onDecrement={() => setSets(sets === null ? null : sets - 1)}
          onIncrement={() => setSets(sets === null ? 1 : sets + 1)}
        />
      </View>

      <Button label="Done" onPress={onClose} />
    </Sheet>
  );
}

interface StepperProps {
  label: string;
  value: string;
  spokenValue: string;
  canDecrement: boolean;
  canIncrement: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
}

/** − value + control. Screen readers treat it as one adjustable element (swipe up or down to change). */
function Stepper({ label, value, spokenValue, canDecrement, canIncrement, onDecrement, onIncrement }: StepperProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const handleAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment' && canIncrement) onIncrement();
    if (e.nativeEvent.actionName === 'decrement' && canDecrement) onDecrement();
  };

  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: spokenValue }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={handleAction}
    >
      <PressableScale onPress={onDecrement} disabled={!canDecrement} style={[styles.stepButton, !canDecrement && styles.dimmed]}>
        <Ionicons name="remove" size={22} color={C.text} />
      </PressableScale>
      <Text style={styles.stepValue}>{value}</Text>
      <PressableScale onPress={onIncrement} disabled={!canIncrement} style={[styles.stepButton, !canIncrement && styles.dimmed]}>
        <Ionicons name="add" size={22} color={C.text} />
      </PressableScale>
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    section: { gap: SPACING.sm },
    presets: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    preset: {
      minWidth: 56,
      height: 44,
      paddingHorizontal: SPACING.md,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetText: { fontSize: 14, ...FONT.semibold, fontVariant: ['tabular-nums'] },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: C.background,
      borderRadius: RADIUS.xl,
      padding: SPACING.xs,
    },
    stepButton: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.lg,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dimmed: { opacity: 0.4 },
    stepValue: { fontSize: 17, color: C.text, ...FONT.bold, fontVariant: ['tabular-nums'] },
  });
}
