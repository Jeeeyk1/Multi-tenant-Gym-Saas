import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';

/**
 * Covers the status bar area on screens whose content scrolls edge to edge (tab roots without a fixed
 * header), so text doesn't scroll under the clock. Render it after the scroll view.
 */
export function StatusBarFill() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={[styles.fill, { height: insets.top, backgroundColor: theme.colors.background }]}
    />
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0 },
});
