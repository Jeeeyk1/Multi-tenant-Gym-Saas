import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { RADIUS } from '../../constants/theme';
import { PHOTO_ASPECT_RATIO } from './ExercisePhotos';
import { Icon } from '../ui';

interface ExerciseThumbnailProps {
  /** The start-position photo, if the exercise has one. */
  uri: string | undefined;
  width: number;
}

/** Small start-position photo for list rows, with an icon when there is no photo or it fails to load. */
export function ExerciseThumbnail({ uri, width }: ExerciseThumbnailProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const [failed, setFailed] = useState(false);
  const size = { width, height: width / PHOTO_ASPECT_RATIO };

  if (!uri || failed) {
    return (
      // Decorative: the row's text names the exercise.
      <View style={[styles.frame, size, { backgroundColor: theme.primaryMuted }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name="barbell-outline" size={24} color={theme.accentText} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      onError={() => setFailed(true)}
      resizeMode="cover"
      style={[styles.frame, size, { backgroundColor: C.border }]}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
