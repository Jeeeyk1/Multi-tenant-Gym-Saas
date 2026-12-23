import React, { useMemo, type ReactNode } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { exerciseMeta, formatRest, spokenRest } from '../../lib/exercise-format';
import { Text } from '../Text';
import { Icon, PressableScale } from '../ui';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import type { RoutineDraftItem } from './routine-draft';

const THUMBNAIL_WIDTH = 54;
/** Chips are drawn 30pt tall; the slop brings their touch area to 44pt. */
const CHIP_HIT_SLOP = { top: 7, bottom: 7, left: 2, right: 2 };

interface RoutineExerciseRowProps {
  item: RoutineDraftItem;
  index: number;
  count: number;
  dragHandle: ReactNode;
  onEdit: (key: string) => void;
  onRemove: (key: string) => void;
  onMove: (from: number, to: number) => void;
}

/** One exercise in the routine builder: drag handle, photo, name, rest and target-set chips, remove. */
export function RoutineExerciseRow({ item, index, count, dragHandle, onEdit, onRemove, onMove }: RoutineExerciseRowProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { exercise } = item;

  const position = `position ${index + 1} of ${count}`;
  const setsLabel = item.targetSets ? `${item.targetSets} ${item.targetSets === 1 ? 'set' : 'sets'}` : 'Sets';
  const accessibilityLabel = exercise
    ? `${exercise.name}, ${position}, rest ${spokenRest(item.restSeconds)}, ${
        item.targetSets ? `${item.targetSets} target ${item.targetSets === 1 ? 'set' : 'sets'}` : 'no target sets'
      }`
    : `Exercise no longer available, ${position}`;

  const actions = [
    ...(exercise ? [{ name: 'activate', label: 'Edit rest and sets' }] : []),
    ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
    ...(index < count - 1 ? [{ name: 'moveDown', label: 'Move down' }] : []),
    { name: 'remove', label: 'Remove' },
  ];

  const handleAction = (e: AccessibilityActionEvent) => {
    switch (e.nativeEvent.actionName) {
      case 'activate':
        if (exercise) onEdit(item.key);
        break;
      case 'moveUp':
        onMove(index, index - 1);
        break;
      case 'moveDown':
        onMove(index, index + 1);
        break;
      case 'remove':
        onRemove(item.key);
        break;
    }
  };

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={actions}
      onAccessibilityAction={handleAction}
    >
      <View style={styles.handle}>{dragHandle}</View>

      <ExerciseThumbnail uri={exercise?.imageUrls[0]} width={THUMBNAIL_WIDTH} />

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1} expandAtLargeText>
          {exercise ? exercise.name : 'Exercise no longer available'}
        </Text>
        <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1} expandAtLargeText>
          {exercise ? exerciseMeta(exercise) : 'Remove it to save this workout'}
        </Text>
        {exercise ? (
          <View style={styles.chips}>
            <PressableScale
              style={styles.chip}
              onPress={() => onEdit(item.key)}
              hitSlop={CHIP_HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={`Rest ${spokenRest(item.restSeconds)}`}
            >
              <Icon name="timer-outline" size={16} color={theme.accentText} />
              <Text style={styles.chipText}>{formatRest(item.restSeconds)}</Text>
            </PressableScale>
            <PressableScale
              style={styles.chip}
              onPress={() => onEdit(item.key)}
              hitSlop={CHIP_HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={item.targetSets ? `${item.targetSets} target ${item.targetSets === 1 ? 'set' : 'sets'}` : 'Target sets'}
            >
              <Icon name="layers-outline" size={16} color={theme.accentText} />
              <Text style={styles.chipText}>{setsLabel}</Text>
            </PressableScale>
          </View>
        ) : null}
      </View>

      <PressableScale
        style={styles.remove}
        onPress={() => onRemove(item.key)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${exercise ? exercise.name : 'exercise'}`}
      >
        <Icon name="close" size={20} color={C.textMuted} />
      </PressableScale>
    </View>
  );
}

/** The grip the member holds to drag a row. */
export function RoutineDragHandle() {
  const { theme } = useTheme();
  return (
    <View style={handleStyles.grip}>
      <Icon name="reorder-three" size={24} color={theme.colors.textMuted} />
    </View>
  );
}

const handleStyles = StyleSheet.create({
  // 44pt touch target for the drag handle.
  grip: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
});

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingVertical: SPACING.sm + 2,
      paddingRight: SPACING.xs,
    },
    handle: { marginLeft: SPACING.xs },
    body: { flex: 1, minWidth: 0, gap: 2 },
    name: { fontSize: 15, color: C.text, ...FONT.semibold },
    chips: { flexDirection: 'row', gap: SPACING.xs + 2, marginTop: SPACING.xs },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 30,
      paddingHorizontal: SPACING.sm + 2,
      borderRadius: RADIUS.pill,
      backgroundColor: theme.primaryMuted,
    },
    chipText: { fontSize: 13, color: C.text, ...FONT.medium, fontVariant: ['tabular-nums'] },
    remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  });
}
