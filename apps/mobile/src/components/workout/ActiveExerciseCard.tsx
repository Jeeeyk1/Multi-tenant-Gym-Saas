import React, { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { WORKOUT_LIMITS } from '../../constants/workout-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { enumLabel } from '../../lib/enum-label';
import { exerciseMeta, formatRest } from '../../lib/exercise-format';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import { Icon, PressableScale } from '../ui';
import { MuscleMapClip } from './MuscleMapClip';
import { SET_COLUMNS, SetRow } from './SetRow';
import { ghostValues, setRowMode, type ActiveExercise, type SetPatch } from './active-workout';
import type { LastSets } from '../../types';

const CLIP_HEIGHT = 150;
/** Column labels shrink to fit their column at the accessibility sizes instead of breaking mid-word. */
const COLUMN_LABEL_FIT = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.4 } as const;

interface ActiveExerciseCardProps {
  exercise: ActiveExercise;
  /** The first exercise with sets left: highlighted, and shows its muscle map. */
  isCurrent: boolean;
  lastTime: LastSets | undefined;
  unit: WeightUnit;
  onOpenOptions: (exerciseKey: string) => void;
  onAddSet: (exerciseKey: string) => void;
  onChangeSet: (exerciseKey: string, setKey: string, patch: SetPatch) => void;
  onEditSetEnd: (exerciseKey: string, setKey: string) => void;
  onCompleteSet: (exerciseKey: string, setKey: string, fill: SetPatch) => void;
  onUncompleteSet: (exerciseKey: string, setKey: string) => void;
  onRemoveSet: (exerciseKey: string, setKey: string) => void;
}

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** One exercise in the active workout: its sets, last time's numbers, and the muscle map while it's current. */
export const ActiveExerciseCard = memo(function ActiveExerciseCard({
  exercise,
  isCurrent,
  lastTime,
  unit,
  onOpenOptions,
  onAddSet,
  onChangeSet,
  onEditSetEnd,
  onCompleteSet,
  onUncompleteSet,
  onRemoveSet,
}: ActiveExerciseCardProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { exercise: library } = exercise;
  const canAddSet = exercise.sets.length < WORKOUT_LIMITS.maxSetsPerExercise;
  const meta = [exerciseMeta(library), `Rest ${formatRest(exercise.restSeconds)}`].filter(Boolean).join(' · ');
  const ghosts = useMemo(() => exercise.sets.map((_, i) => ghostValues(exercise, i, lastTime)), [exercise, lastTime]);

  return (
    <View style={[styles.card, isCurrent && { borderColor: theme.primary }]}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text style={styles.name} accessibilityRole="header">
            {library.name}
          </Text>
          <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1} expandAtLargeText>
            {meta}
          </Text>
          {lastTime ? (
            <Text variant="caption" style={{ color: C.textMuted }}>
              {`Last time ${formatShortDate(lastTime.performedAt)}`}
            </Text>
          ) : null}
        </View>
        <PressableScale
          onPress={() => onOpenOptions(exercise.key)}
          style={styles.options}
          accessibilityRole="button"
          accessibilityLabel={`Options for ${library.name}`}
        >
          <Icon name="ellipsis-horizontal" size={20} color={C.textMuted} />
        </PressableScale>
      </View>

      {isCurrent && library.muscleClipUrl ? (
        <Animated.View entering={FadeIn} exiting={FadeOut}>
          <MuscleMapClip
            uri={library.muscleClipUrl}
            muscleLabel={library.muscleGroup ? enumLabel(library.muscleGroup) : enumLabel(library.primaryMuscles[0] ?? '')}
            height={CLIP_HEIGHT}
          />
        </Animated.View>
      ) : null}

      <View style={styles.columns} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text {...COLUMN_LABEL_FIT} style={[styles.columnLabel, { width: SET_COLUMNS.number }]}>
          Set
        </Text>
        <Text {...COLUMN_LABEL_FIT} style={[styles.columnLabel, styles.flex]}>
          Last
        </Text>
        {exercise.usesWeight ? (
          <Text {...COLUMN_LABEL_FIT} style={[styles.columnLabel, styles.centered, { width: SET_COLUMNS.input }]}>
            {unit}
          </Text>
        ) : null}
        <Text {...COLUMN_LABEL_FIT} style={[styles.columnLabel, styles.centered, { width: SET_COLUMNS.input }]}>
          {exercise.mode === 'time' ? 'Sec' : 'Reps'}
        </Text>
        <View style={{ width: SET_COLUMNS.tick }} />
      </View>

      <View style={styles.sets}>
        {exercise.sets.map((set, i) => (
          <Animated.View key={set.key} entering={FadeIn} exiting={FadeOut}>
            <SetRow
              exerciseKey={exercise.key}
              index={i}
              set={set}
              mode={setRowMode(set, exercise.mode)}
              usesWeight={exercise.usesWeight}
              ghostReps={ghosts[i].reps ?? null}
              ghostDurationSeconds={ghosts[i].durationSeconds ?? null}
              ghostWeightKg={ghosts[i].weightKg ?? null}
              lastTime={lastTime?.sets[i]}
              unit={unit}
              onChange={onChangeSet}
              onEditEnd={onEditSetEnd}
              onComplete={onCompleteSet}
              onUncomplete={onUncompleteSet}
              onRemove={onRemoveSet}
            />
          </Animated.View>
        ))}
      </View>

      {canAddSet ? (
        <PressableScale
          onPress={() => onAddSet(exercise.key)}
          style={styles.addSet}
          accessibilityRole="button"
          accessibilityLabel={`Add a set to ${library.name}`}
        >
          <Icon name="add" size={20} color={theme.accentText} />
          <Text style={styles.addSetText}>Add set</Text>
        </PressableScale>
      ) : null}
    </View>
  );
});

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    flex: { flex: 1 },
    centered: { textAlign: 'center' },
    card: {
      gap: SPACING.sm,
      padding: SPACING.sm,
      paddingTop: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm, paddingLeft: SPACING.sm },
    titles: { flex: 1, minWidth: 0, gap: 2 },
    name: { fontSize: 16, lineHeight: 21, color: C.text, ...FONT.bold },
    options: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -SPACING.sm },
    columns: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingHorizontal: SPACING.sm },
    columnLabel: { fontSize: 11, color: C.textMuted, ...FONT.semibold },
    sets: { gap: SPACING.xs },
    addSet: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      minHeight: 44,
      paddingVertical: SPACING.xs,
      borderRadius: RADIUS.lg,
      backgroundColor: theme.primaryMuted,
    },
    addSetText: { flexShrink: 1, fontSize: 14, color: C.text, ...FONT.semibold, textAlign: 'center' },
  });
}
