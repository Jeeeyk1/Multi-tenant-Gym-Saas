import React, { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { OverloadResult } from '../../constants/enums';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import { Button, Icon } from '../ui';
import { ProgressNote } from './ProgressNote';
import { WorkoutStatTiles, type WorkoutStats } from './WorkoutStatTiles';
import type { ExerciseProgress } from '../../types';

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
  /** The API's comparison per exercise, once saved. */
  progress?: (Pick<ExerciseProgress, 'exerciseId' | 'result' | 'kind' | 'previousValue' | 'currentValue'> & {
    exerciseName: string;
  })[];
}

/** After Finish: saving, saved, or not saved yet (with Retry). */
export function WorkoutSummary({ stats, unit, state, progress = [] }: WorkoutSummaryProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const insets = useSafeAreaInsets();

  const improved = progress.filter((p) => p.result === OverloadResult.IMPROVED);
  const baselines = progress.filter((p) => p.result === OverloadResult.BASELINE);

  const heading =
    state.status === 'saved' ? 'Workout saved' : state.status === 'saving' ? 'Saving your workout' : 'Not saved yet';

  // Centred while it fits; scrolls when it doesn't (the large text sizes, a long progress list), so the actions at
  // the end stay reachable. Equal top and bottom padding keeps the centring as it was.
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.wrap, { paddingVertical: insets.bottom + SPACING.sm }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.hero}>
        {state.status === 'saving' ? (
          <View style={[styles.badge, { backgroundColor: theme.primaryMuted }]}>
            <ActivityIndicator color={theme.accentText} />
          </View>
        ) : (
          <Animated.View
            entering={ZoomIn.springify().damping(12)}
            style={[styles.badge, { backgroundColor: state.status === 'saved' ? theme.primary : C.warningBg }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Icon
              name={state.status === 'saved' ? 'checkmark' : 'cloud-offline-outline'}
              size={32}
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

      {improved.length > 0 || baselines.length > 0 ? (
        <Animated.View entering={FadeInDown.delay(200).springify().damping(18)} style={styles.progress}>
          {improved.map((p) => (
            <View key={p.exerciseId} style={styles.progressRow}>
              <Text style={styles.progressName} numberOfLines={1} expandAtLargeText>
                {p.exerciseName}
              </Text>
              <ProgressNote progress={p} unit={unit} />
            </View>
          ))}
          {baselines.length > 0 ? (
            <Text variant="caption" style={{ color: C.textMuted }}>
              {`New baseline (next time is compared with this): ${baselines.map((p) => p.exerciseName).join(', ')}`}
            </Text>
          ) : null}
        </Animated.View>
      ) : null}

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
    </ScrollView>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    scroll: { flex: 1 },
    wrap: { flexGrow: 1, paddingHorizontal: SPACING.md, justifyContent: 'center', gap: SPACING.xl },
    hero: { alignItems: 'center', gap: SPACING.sm },
    badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.sm },
    message: { color: C.textSecondary, textAlign: 'center', marginTop: SPACING.xs },
    actions: { gap: SPACING.sm },
    progress: {
      gap: SPACING.sm,
      padding: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    progressRow: { gap: SPACING.xs },
    progressName: { fontSize: 15, color: C.text, ...FONT.semibold },
  });
}
