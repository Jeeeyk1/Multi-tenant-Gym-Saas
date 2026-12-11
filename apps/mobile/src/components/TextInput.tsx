import React, { type Ref } from 'react';
import { Platform, TextInput as RNTextInput, useWindowDimensions, type TextInputProps } from 'react-native';

/**
 * iOS only applies a field's font when its text props change, and React Native reuses a field's native view, so
 * neither a re-render nor a remount picks up a system text size change made while the app is open (BUG-0128).
 * iOS ignores a `maxFontSizeMultiplier` below 1, so a value derived from the scale changes the props without
 * capping anything. Dividing by 4 keeps every iOS scale (0.82 to 3.57) below 1 and far enough apart to count as a
 * change.
 */
const SCALE_MARKER_DIVISOR = 4;

/**
 * React Native's TextInput, updated in place when the system text size changes: placeholder and typed text take
 * the new size, and the field keeps its text and focus. A caller's own `maxFontSizeMultiplier` is left alone.
 */
export function TextInput({ ref, maxFontSizeMultiplier, ...props }: TextInputProps & { ref?: Ref<RNTextInput> }) {
  const { fontScale } = useWindowDimensions();
  const scaleMarker = Platform.OS === 'ios' ? fontScale / SCALE_MARKER_DIVISOR : undefined;
  return <RNTextInput ref={ref} maxFontSizeMultiplier={maxFontSizeMultiplier ?? scaleMarker} {...props} />;
}
