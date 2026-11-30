import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { RADIUS, SPACING } from '../../constants/theme';
import { formatWeight, type WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import { Button } from '../ui';

export interface SummaryStats {
  title: string;
  durationMinutes: number;
  exercises: number;
  sets: number;
  volumeKg: number;
  caloriesBurned: number | null;
  avgHeartRate: number | null;
}

type SummaryState =
  | { status: 'saved'; onDone: () => void }
  | { status: 'saving' }
  /** No `onRetry` when a retry can't help (the API rejected the workout); then only Keep editing and Discard. */
  | { status: 'error'; message: string; onRetry?: () => void; onKeepEditing: () => void; onDiscard: () => void };

interface WorkoutSummaryProps {
  stats: SummaryStats;
  unit: WeightUnit;
  state: SummaryState;
}

/** After Finish: saving, saved, or not saved yet (with Retry). */
export function WorkoutSummary({ stats, unit, state }: WorkoutSummaryProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const tiles = [
    { label: 'Minutes', value: String(stats.durationMinutes) },
    { label: 'Exercises', value: String(stats.exercises) },
    { label: 'Sets', value: String(stats.sets) },
    ...(stats.volumeKg > 0 ? [{ label: `Volume (${unit})`, value: formatWeight(stats.volumeKg, unit) }] : []),
    ...(stats.caloriesBurned ? [{ label: 'Calories', value: String(stats.caloriesBurned) }] : []),
    ...(stats.avgHeartRate ? [{ label: 'Avg heart rate', value: `${stats.avgHeartRate}` }] : []),
  ];

  const heading =
    state.status === 'saved' ? 'Workout saved' : state.status === 'saving' ? 'Saving your workout' : 'Not saved yet';

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        {state.status === 'saving' ? (
          <View style={[styles.badge, { backgroundColor: theme.primaryMuted }]}>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : (
          <Animated.View
            entering={ZoomIn.springify().damping(12)}
            style={[styles.badge, { backgroundColor: state.status === 'saved' ? theme.primary : C.warningBg }]}
          >
            <Ionicons
              name={state.status === 'saved' ? 'checkmark' : 'cloud-offline-outline'}
              size={34}
              color={state.status === 'saved' ? theme.onPrimary : C.warning}
            />
          </Animated.View>
        )}
        <Text variant="h2" style={{ color: C.text }} accessibilityRole="header" accessibilityLiveRegion="polite">
          {heading}
        </Text>
        <Text variant="label" style={{ color: C.textMuted }}>
          {stats.title}
        </Text>
        {state.status === 'error' ? (
          <Text variant="label" style={styles.message} accessibilityRole="alert">
            {state.message}
          </Text>
        ) : null}
      </View>

      <Animated.View entering={FadeInDown.delay(120).springify().damping(18)} style={styles.tiles}>
        {tiles.map((tile) => (
          <View key={tile.label} style={styles.tile} accessible accessibilityLabel={`${tile.label}: ${tile.value}`}>
            <Text variant="metric" style={{ color: C.text }}>
              {tile.value}
            </Text>
            <Text variant="caption" style={{ color: C.textMuted }}>
              {tile.label}
            </Text>
          </View>
        ))}
      </Animated.View>

      <View style={styles.actions}>
        {state.status === 'saved' ? <Button label="Done" onPress={state.onDone} /> : null}
        {state.status === 'error' ? (
          <>
            {state.onRetry ? <Button label="Try again" icon="refresh" onPress={state.onRetry} /> : null}
            <Button
              label="Keep editing"
              variant={state.onRetry ? 'secondary' : 'primary'}
              onPress={state.onKeepEditing}
            />
            <Button label="Discard workout" variant="ghost" onPress={state.onDiscard} />
          </>
        ) : null}
      </View>
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    wrap: { flex: 1, paddingHorizontal: SPACING.md, justifyContent: 'center', gap: SPACING.xl },
    hero: { alignItems: 'center', gap: SPACING.sm },
    badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.sm },
    message: { color: C.textSecondary, textAlign: 'center', marginTop: SPACING.xs },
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
    actions: { gap: SPACING.sm },
  });
}
