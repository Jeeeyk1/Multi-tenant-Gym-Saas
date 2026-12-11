import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { STAFF_COLORS as COLORS, SPACING, FONT } from '../constants/theme';
import { Icon } from './ui';
import { useIsLargeText } from '../hooks/large-text';

interface StaffHeaderProps {
  /** Big page title. */
  title: string;
  /** Small accent line above the title (e.g. a greeting). Ignored when `onBack` is set. */
  greeting?: string;
  /** Muted line below the title (e.g. a count). Ignored when `onBack` is set. */
  subtitle?: string;
  /** Right-aligned node — a pill, button, or action. */
  right?: React.ReactNode;
  /** Renders a back chevron before the title instead of the greeting/subtitle block. */
  onBack?: () => void;
  /** Hairline divider under the header (used by list screens). */
  borderBottom?: boolean;
}

/**
 * One header for every staff screen. Uses real safe-area insets instead of a
 * hardcoded iOS gap, so notched Androids and every iPhone size sit correctly.
 * Uses staff colors only, not the gym's theme.
 */
export function StaffHeader({
  title,
  greeting,
  subtitle,
  right,
  onBack,
  borderBottom,
}: StaffHeaderProps) {
  const insets = useSafeAreaInsets();
  // Beside a large action the title had to shrink and the subtitle broke mid-word (BUG-0126), so it stacks.
  const stacked = useIsLargeText();

  return (
    <View
      style={[
        styles.wrap,
        stacked && styles.wrapStacked,
        { paddingTop: insets.top + SPACING.sm },
        borderBottom && styles.borderBottom,
      ]}
    >
      <View style={stacked ? undefined : styles.left}>
        {onBack ? (
          <View style={styles.backRow}>
            <TouchableOpacity
              onPress={onBack}
              hitSlop={10}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Icon name="arrow-back" size={24} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {title}
            </Text>
          </View>
        ) : (
          <>
            {greeting ? (
              <Text style={[styles.greeting, { color: COLORS.primary }]}>{greeting}</Text>
            ) : null}
            {/* Shrinks rather than wrapping mid-word ("Announcement" / "s") at large text sizes. */}
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {title}
            </Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </>
        )}
      </View>
      {right ? <View style={stacked ? styles.rightStacked : styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
  },
  wrapStacked: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: SPACING.sm },
  borderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  left: { flex: 1, minWidth: 0 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  greeting: { fontSize: 13, ...FONT.medium, marginBottom: 4 },
  // Text's default variant sets a 24 pt line height, which clipped the tops of 26 pt letters.
  title: { fontSize: 26, color: COLORS.text, ...FONT.bold },
  subtitle: { fontSize: 13, color: COLORS.textMuted, ...FONT.regular, marginTop: 2 },
  right: { flexShrink: 0, marginTop: 2 },
  rightStacked: { alignSelf: 'flex-start' },
});
