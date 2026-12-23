import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { exerciseMeta, formatLoggedSet } from '../../lib/exercise-format';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { ProgressNote } from './ProgressNote';
import type { ExerciseProgress, LibraryExercise, LoggedSet } from '../../types';

const THUMBNAIL_WIDTH = 54;

interface SessionExerciseCardProps {
  /** Null when the exercise has since left the library; its sets still show. */
  exercise: LibraryExercise | null;
  sets: LoggedSet[];
  /** The API's comparison with last time; null for sessions saved before progress tracking. */
  progress: ExerciseProgress | null;
  unit: WeightUnit;
}

/** One exercise in a logged session: name, muscle and equipment, and its sets. Read-only. */
export function SessionExerciseCard({ exercise, sets, progress, unit }: SessionExerciseCardProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const name = exercise?.name ?? 'Exercise no longer available';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <ExerciseThumbnail uri={exercise?.imageUrls[0]} width={THUMBNAIL_WIDTH} />
        <View style={styles.titles}>
          <Text style={styles.name} accessibilityRole="header">
            {name}
          </Text>
          {exercise ? (
            <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1} expandAtLargeText>
              {exerciseMeta(exercise)}
            </Text>
          ) : null}
        </View>
      </View>

      <ProgressNote progress={progress} unit={unit} />

      <View style={styles.sets}>
        {sets.map((set) => (
          <LoggedSetRow key={set.setNumber} set={set} unit={unit} styles={styles} />
        ))}
      </View>
    </View>
  );
}

interface LoggedSetRowProps {
  set: LoggedSet;
  unit: WeightUnit;
  styles: ReturnType<typeof makeStyles>;
}

/** One logged set: "1   60 kg × 8". Kept on its own so a later "beat last time" mark can sit on the row. */
function LoggedSetRow({ set, unit, styles }: LoggedSetRowProps) {
  const value = formatLoggedSet(set, unit, true);
  return (
    <View style={styles.setRow} accessible accessibilityLabel={`Set ${set.setNumber}: ${value}`}>
      <Text style={styles.setNumber}>{set.setNumber}</Text>
      <Text style={styles.setValue}>{value}</Text>
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    card: {
      gap: SPACING.sm,
      padding: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 4 },
    titles: { flex: 1, minWidth: 0, gap: 2 },
    name: { fontSize: 15, color: C.text, ...FONT.semibold },
    sets: { gap: 2 },
    setRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingVertical: SPACING.xs + 2,
      paddingHorizontal: SPACING.sm,
      borderRadius: RADIUS.md,
      backgroundColor: C.background,
    },
    setNumber: { width: 20, fontSize: 13, color: C.textMuted, ...FONT.bold, fontVariant: ['tabular-nums'] },
    setValue: { fontSize: 15, color: C.text, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  });
}
