import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { RADIUS, SPACING } from '../../constants/theme';

const DOTS = 3;
const STEP_MS = 160;

/** Three pulsing dots in a coach bubble while the reply is on its way. */
export function CoachTypingIndicator() {
  const { theme } = useTheme();
  const C = theme.colors;
  const values = useRef(Array.from({ length: DOTS }, () => new Animated.Value(0.3))).current;

  useEffect(() => {
    const loops = values.map((value, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * STEP_MS),
          Animated.timing(value, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(value, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay((DOTS - 1 - i) * STEP_MS),
        ]),
      ),
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [values]);

  return (
    <View
      style={[styles.bubble, { backgroundColor: C.surface, borderColor: C.border }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Coach is typing"
      accessibilityLiveRegion="polite"
      testID="coach-typing-indicator"
    >
      {values.map((value, i) => (
        <Animated.View key={i} style={[styles.dot, { backgroundColor: C.textMuted, opacity: value }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 6,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
