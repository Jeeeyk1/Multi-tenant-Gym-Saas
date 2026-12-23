import React from 'react';
import { StyleSheet, Text as RNText, useWindowDimensions, type TextProps } from 'react-native';
import { ACCESSIBILITY_FONT_SCALE } from '../hooks/large-text';
import { lineHeightFor, maxFontScaleFor, type as typeStyles } from '../theme/typography';

type Variant = keyof typeof typeStyles;

/** Themed Text — always applies the correct font family via `variant` so nothing falls
 * back to the system font by accident. Wraps React Native's Text; usage is unchanged
 * (local `style` overrides win over the variant default, same as before).
 * A local `fontSize` without its own `lineHeight` gets a proportional one instead of the
 * variant's, which would clip larger text. Text stops growing at the app's maximum size
 * (`maxFontScaleFor`) unless the caller passes its own `maxFontSizeMultiplier`.
 * `expandAtLargeText` lifts `numberOfLines` at the accessibility sizes, for names and titles that must be read in
 * full there (two exercises both cut to "Barb…" can't be told apart); previews and meta lines keep their limit. */
export function Text({
  variant = 'body',
  style,
  maxFontSizeMultiplier,
  numberOfLines,
  expandAtLargeText = false,
  ...props
}: TextProps & { variant?: Variant; expandAtLargeText?: boolean }) {
  // A system text size change while the app is open: iOS keeps each text's old measured box, so re-rendering
  // isn't enough (BUG-0110). The key remounts the text at the new scale; the change is rare, so this is cheap.
  const { fontScale } = useWindowDimensions();
  const local = StyleSheet.flatten(style);
  const derived =
    local?.fontSize != null && local.lineHeight == null ? { lineHeight: lineHeightFor(local.fontSize) } : null;
  const fontSize = local?.fontSize ?? typeStyles[variant].fontSize;
  const lineLimit = expandAtLargeText && fontScale >= ACCESSIBILITY_FONT_SCALE ? undefined : numberOfLines;
  return (
    <RNText
      // The line limit is in the key too: a text that keeps its native view when the limit is lifted can be drawn
      // with its old one-line layout inside a two-line box (BUG-0220).
      key={`${fontScale}-${lineLimit ?? 'all'}`}
      style={[typeStyles[variant], style, derived]}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? maxFontScaleFor(fontSize)}
      numberOfLines={lineLimit}
      {...props}
    />
  );
}
