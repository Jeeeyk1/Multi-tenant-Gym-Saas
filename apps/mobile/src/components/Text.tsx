import React from 'react';
import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { lineHeightFor, type as typeStyles } from '../theme/typography';

type Variant = keyof typeof typeStyles;

/** Themed Text — always applies the correct font family via `variant` so nothing falls
 * back to the system font by accident. Wraps React Native's Text; usage is unchanged
 * (local `style` overrides win over the variant default, same as before).
 * A local `fontSize` without its own `lineHeight` gets a proportional one instead of the
 * variant's, which would clip larger text. */
export function Text({ variant = 'body', style, ...props }: TextProps & { variant?: Variant }) {
  const local = StyleSheet.flatten(style);
  const derived =
    local?.fontSize != null && local.lineHeight == null ? { lineHeight: lineHeightFor(local.fontSize) } : null;
  return <RNText style={[typeStyles[variant], style, derived]} {...props} />;
}
