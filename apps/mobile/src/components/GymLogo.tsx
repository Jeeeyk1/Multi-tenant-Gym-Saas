import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { BRAND, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

const PADDING = SPACING.xs + 2;
// A wordmark gets up to three times the tile's height in width, so it reads instead of shrinking into a square.
const MAX_ASPECT = 3;

/**
 * A gym's uploaded logo on a white tile. Gyms upload logos made for white paper, often transparent, so the tile keeps
 * them readable in dark mode. Show the gym name next to it: a thin wordmark can still be hard to read.
 */
export function GymLogo({ uri, height }: { uri: string; height: number }) {
  const { theme } = useTheme();
  const [aspect, setAspect] = useState(1);
  const imageHeight = height - PADDING * 2;
  const imageWidth = imageHeight * aspect;

  return (
    <View style={[styles.tile, { height, width: imageWidth + PADDING * 2, borderColor: theme.colors.border }]}>
      <Image
        source={{ uri }}
        style={{ width: imageWidth, height: imageHeight }}
        resizeMode="contain"
        onLoad={(e) => {
          const { width, height: sourceHeight } = e.nativeEvent.source;
          if (width > 0 && sourceHeight > 0) setAspect(Math.min(MAX_ASPECT, Math.max(1, width / sourceHeight)));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: BRAND.white,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: PADDING,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
