import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { OverloadResult } from '../../constants/enums';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { formatOverloadGain } from '../../lib/exercise-format';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import type { ExerciseProgress } from '../../types';

interface ProgressNoteProps {
  /** The API's stored comparison. Not improved, or none (older sessions), shows nothing. */
  progress: Pick<ExerciseProgress, 'result' | 'kind' | 'previousValue' | 'currentValue'> | null;
  unit: WeightUnit;
}

/**
 * "Beat last time · +40 kg volume" for an improved exercise; a quiet note for a baseline, which means either the
 * first time or a switch between reps and time, so the wording covers both.
 */
export function ProgressNote({ progress, unit }: ProgressNoteProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  if (!progress) return null;

  if (progress.result === OverloadResult.BASELINE) {
    return (
      <Text variant="caption" style={{ color: C.textMuted }}>
        New baseline: next time is compared with this
      </Text>
    );
  }
  if (progress.result !== OverloadResult.IMPROVED) return null;

  const gain = formatOverloadGain(progress, unit);
  const label = gain ? `Beat last time · ${gain}` : 'Beat last time';
  return (
    <View style={[styles.pill, { backgroundColor: theme.primaryMuted }]} accessible accessibilityLabel={label}>
      <Ionicons name="trending-up" size={14} color={C.text} />
      <Text style={[styles.text, { color: C.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.pill,
  },
  text: { fontSize: 13, ...FONT.semibold, fontVariant: ['tabular-nums'] },
});
