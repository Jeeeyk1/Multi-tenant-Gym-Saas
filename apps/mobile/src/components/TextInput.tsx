import React, { type Ref } from 'react';
import { StyleSheet, TextInput as RNTextInput, useWindowDimensions, type TextInputProps } from 'react-native';
import { maxFontScaleFor } from '../theme/typography';

/**
 * iOS only applies a field's font when its text props change, and React Native reuses a field's native view, so
 * neither a re-render nor a remount picks up a system text size change made while the app is open (BUG-0128).
 * Adding a tiny amount derived from the scale to the app's text-size cap changes the props on every scale change
 * without moving the cap by any visible amount (at most 0.004x).
 */
const SCALE_MARKER_DIVISOR = 1000;

/**
 * React Native's TextInput, updated in place when the system text size changes: placeholder and typed text take
 * the new size, and the field keeps its text and focus. Typed text stops growing at the app's maximum text size,
 * like `Text`. A caller's own `maxFontSizeMultiplier` is left alone.
 */
export function TextInput({ ref, maxFontSizeMultiplier, style, ...props }: TextInputProps & { ref?: Ref<RNTextInput> }) {
  const { fontScale } = useWindowDimensions();
  const cap = maxFontScaleFor(StyleSheet.flatten(style)?.fontSize) + fontScale / SCALE_MARKER_DIVISOR;
  return <RNTextInput ref={ref} style={style} maxFontSizeMultiplier={maxFontSizeMultiplier ?? cap} {...props} />;
}
