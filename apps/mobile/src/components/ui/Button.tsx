import React from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { RADIUS, SIZE, SPACING } from '../../constants/theme';
import { fonts } from '../../theme/typography';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { PressableScale } from './PressableScale';
import { Icon, type IconName } from './Icon';
import { useIsLargeText } from '../../hooks/large-text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
/** idle → loading while the request runs → success for a moment after it lands. */
export type ButtonStatus = 'idle' | 'loading' | 'success';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** large = member screens (at least 52pt), compact = staff screens and inline actions (at least 44pt). */
  size?: 'large' | 'compact';
  status?: ButtonStatus;
  /** Label shown while status is success. Defaults to the normal label. */
  successLabel?: string;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  testID?: string;
}

/** The app's one button. Uses the gym's colour for primary; presses and success give haptics. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'large',
  status = 'idle',
  successLabel,
  icon,
  disabled,
  style,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const busy = status === 'loading';
  const inactive = disabled || busy || status === 'success';
  // At the accessibility sizes the icon sits above the label and the side padding narrows, so a long word like
  // "Regenerate" fits on one line instead of breaking mid-word.
  const largeText = useIsLargeText();

  const palette = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: C.surface, fg: C.text, border: C.border },
    ghost: { bg: 'transparent', fg: C.text, border: 'transparent' },
    danger: { bg: C.errorBg, fg: C.error, border: C.errorBg },
  }[variant];

  return (
    <PressableScale
      onPress={() => {
        if (variant === 'primary') haptic.press();
        onPress();
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy }}
      testID={testID}
      style={[
        styles.base,
        largeText && styles.baseLargeText,
        {
          minHeight: size === 'large' ? SIZE.buttonMember : SIZE.buttonStaff,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={[styles.row, largeText && styles.stacked]}>
          {status === 'success' ? (
            <Animated.View entering={ZoomIn.springify().damping(14)}>
              <Icon name="checkmark" size={20} color={palette.fg} />
            </Animated.View>
          ) : icon ? (
            <Icon name={icon} size={20} color={palette.fg} />
          ) : null}
          <Text style={[styles.label, { color: palette.fg, fontSize: size === 'large' ? 16 : 14 }]}>
            {status === 'success' ? successLabel ?? label : label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.button,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  baseLargeText: { paddingHorizontal: SPACING.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, flexShrink: 1 },
  stacked: { flexDirection: 'column', gap: SPACING.xs },
  // Wraps at the largest accessibility text sizes instead of being cut off.
  label: { fontFamily: fonts.headingBold, flexShrink: 1, textAlign: 'center' },
});
