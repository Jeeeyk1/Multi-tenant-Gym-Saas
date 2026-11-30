import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { SPACING } from '../../constants/theme';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import { Button } from '../ui';
import { WorkoutStatTiles, type WorkoutStats } from './WorkoutStatTiles';

export interface SummaryStats extends WorkoutStats {
  title: string;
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

      <Animated.View entering={FadeInDown.delay(120).springify().damping(18)}>
        <WorkoutStatTiles stats={stats} unit={unit} />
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
    actions: { gap: SPACING.sm },
  });
}
