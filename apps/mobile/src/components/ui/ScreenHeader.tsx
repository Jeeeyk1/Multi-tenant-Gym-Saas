import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { SPACING } from '../../constants/theme';
import { Text } from '../Text';
import { PressableScale } from './PressableScale';
import { Icon } from './Icon';
import { useIsLargeText } from '../../hooks/large-text';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Shows a back chevron with a 44pt tap area. */
  onBack?: () => void;
  /** Right-aligned action, e.g. an icon button. */
  right?: React.ReactNode;
}

/**
 * Header for member screens, in the gym's theme. Uses safe-area insets instead of a fixed
 * top padding. Staff screens keep using StaffHeader (fixed staff colours).
 */
export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const insets = useSafeAreaInsets();
  const largeText = useIsLargeText();

  const back = onBack ? (
    <PressableScale onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
      <Icon name="chevron-back" size={24} color={C.text} />
    </PressableScale>
  ) : null;
  const stacked = largeText && Boolean(onBack || right);
  const titles = (
    <View style={stacked ? undefined : styles.titles}>
      <Text variant={onBack ? 'h2' : 'h1'} style={{ color: C.text }} accessibilityRole="header" numberOfLines={2} expandAtLargeText>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="caption" style={{ color: C.textMuted }} numberOfLines={1} expandAtLargeText>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );

  // At the accessibility sizes the title gets the full width on its own row, so words don't break mid-word.
  if (stacked) {
    return (
      <View style={[styles.stacked, { paddingTop: insets.top + SPACING.sm }]}>
        <View style={styles.controls}>
          {back}
          {right ? <View style={styles.right}>{right}</View> : null}
        </View>
        {titles}
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + SPACING.sm }]}>
      {back}
      {titles}
      {right ? <View>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
  },
  // 44pt minimum tap target; pulled left so the chevron lines up with the content edge.
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  titles: { flex: 1, minWidth: 0 },
  stacked: { gap: SPACING.xs, paddingHorizontal: SPACING.md, paddingBottom: SPACING.md },
  controls: { flexDirection: 'row', alignItems: 'center' },
  right: { marginLeft: 'auto' },
});
