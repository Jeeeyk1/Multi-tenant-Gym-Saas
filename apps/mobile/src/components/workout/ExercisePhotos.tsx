import React, { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../constants/theme';

/** The library's photos are 750×500. */
export const PHOTO_ASPECT_RATIO = 3 / 2;
/** free-exercise-db stores the start position first, then the finish position. */
const PHOTO_LABELS = ['Start', 'Finish'];

interface ExercisePhotosProps {
  urls: string[];
}

/** Start and finish position photos for an exercise, side by side. */
export function ExercisePhotos({ urls }: ExercisePhotosProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme.colors), [theme.colors]);
  if (urls.length === 0) return null;

  return (
    <View style={styles.row}>
      {urls.slice(0, PHOTO_LABELS.length).map((url, i) => (
        <View key={url} style={styles.item}>
          <Image
            source={{ uri: url }}
            style={styles.photo}
            resizeMode="cover"
            accessibilityLabel={`${PHOTO_LABELS[i]} position`}
          />
          <Text style={styles.label}>{PHOTO_LABELS[i]}</Text>
        </View>
      ))}
    </View>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', gap: SPACING.sm },
    item: { flex: 1, gap: SPACING.xs },
    photo: { width: '100%', aspectRatio: PHOTO_ASPECT_RATIO, borderRadius: RADIUS.md, backgroundColor: C.border },
    label: { fontSize: 12, color: C.textMuted, ...FONT.medium, textAlign: 'center' },
  });
}
