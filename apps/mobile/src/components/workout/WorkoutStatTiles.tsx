import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { RADIUS, SPACING } from '../../constants/theme';
import { formatWeight, type WeightUnit } from '../../lib/units';
import { useIsLargeText } from '../../hooks/large-text';
import { Text } from '../Text';

/** The numbers shown after a workout and on a logged session. */
export interface WorkoutStats {
  durationMinutes: number;
  exercises: number;
  sets: number;
  volumeKg: number;
  caloriesBurned: number | null;
  avgHeartRate: number | null;
}

/** Minutes always; the rest only when there is something to show (no sets, no volume, no HealthKit numbers). */
function tilesFor(stats: WorkoutStats, unit: WeightUnit) {
  return [
    { label: 'Minutes', value: String(stats.durationMinutes) },
    ...(stats.exercises > 0 ? [{ label: 'Exercises', value: String(stats.exercises) }] : []),
    ...(stats.sets > 0 ? [{ label: 'Sets', value: String(stats.sets) }] : []),
    ...(stats.volumeKg > 0 ? [{ label: `Volume (${unit})`, value: Number(formatWeight(stats.volumeKg, unit)).toLocaleString('en-US', { maximumFractionDigits: 2 }) }] : []),
    ...(stats.caloriesBurned ? [{ label: 'Calories', value: String(stats.caloriesBurned) }] : []),
    ...(stats.avgHeartRate ? [{ label: 'Avg heart rate', value: String(stats.avgHeartRate) }] : []),
  ];
}

export function WorkoutStatTiles({ stats, unit }: { stats: WorkoutStats; unit: WeightUnit }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  // One tile per row at the accessibility sizes, so labels like "Exercises" keep their words whole.
  const largeText = useIsLargeText();

  return (
    <View style={styles.tiles}>
      {tilesFor(stats, unit).map((tile) => (
        <View key={tile.label} style={[styles.tile, largeText && styles.tileFull]} accessible accessibilityLabel={`${tile.label}: ${tile.value}`}>
          <Text variant="metric" style={{ color: C.text }}>
            {tile.value}
          </Text>
          <Text variant="caption" style={{ color: C.textMuted }}>
            {tile.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    tile: {
      flexBasis: '31%',
      flexGrow: 1,
      alignItems: 'center',
      gap: 2,
      paddingVertical: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    tileFull: { flexBasis: '100%' },
  });
}
