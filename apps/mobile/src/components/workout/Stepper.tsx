import React, { useMemo } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { Text } from '../Text';
import { PressableScale } from '../ui';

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
export function Stepper({ label, value, spokenValue, canDecrement, canIncrement, onDecrement, onIncrement }: StepperProps) {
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
