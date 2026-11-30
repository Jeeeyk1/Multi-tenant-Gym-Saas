import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { exerciseMeta, formatLoggedSet } from '../../lib/exercise-format';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../Text';
import { PHOTO_ASPECT_RATIO } from './ExercisePhotos';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import type { LibraryExercise, LoggedSet } from '../../types';

const THUMBNAIL_WIDTH = 54;

interface SessionExerciseCardProps {
  /** Null when the exercise has since left the library; its sets still show. */
  exercise: LibraryExercise | null;
  sets: LoggedSet[];
  unit: WeightUnit;
}

/** One exercise in a logged session: name, muscle and equipment, and its sets. Read-only. */
export function SessionExerciseCard({ exercise, sets, unit }: SessionExerciseCardProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const name = exercise?.name ?? 'Exercise no longer available';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {exercise ? (
          <ExerciseThumbnail uri={exercise.imageUrls[0]} width={THUMBNAIL_WIDTH} />
        ) : (
          <View style={[styles.missing, { backgroundColor: C.border }]}>
            <Ionicons name="help-outline" size={20} color={C.textMuted} />
          </View>
        )}
        <View style={styles.titles}>
          <Text style={styles.name} accessibilityRole="header">
            {name}
          </Text>
          {exercise ? (
            <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1}>
              {exerciseMeta(exercise)}
            </Text>
          ) : null}
        </View>
      </View>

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
    missing: {
      width: THUMBNAIL_WIDTH,
      height: THUMBNAIL_WIDTH / PHOTO_ASPECT_RATIO,
      borderRadius: RADIUS.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titles: { flex: 1, minWidth: 0, gap: 2 },
    name: { fontSize: 15, lineHeight: 20, color: C.text, ...FONT.semibold },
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
