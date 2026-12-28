import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { FONT, SPACING } from '../../constants/theme';
import { useIsLargeText } from '../../hooks/large-text';
import { Text } from '../Text';

interface InfoRowProps {
  label: string;
  value: string;
  labelStyle?: StyleProp<TextStyle>;
  valueStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}

/**
 * A label and its value, value on the right. At the accessibility sizes the value goes under the label, so a long
 * value (a plan name, a date, a membership number) wraps at word boundaries instead of running off the card.
 */
export function InfoRow({ label, value, labelStyle, valueStyle, style }: InfoRowProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const stacked = useIsLargeText();
  return (
    <View style={[stacked ? styles.stacked : styles.inline, style]}>
      <Text style={[styles.label, { color: C.textSecondary }, labelStyle]}>{label}</Text>
      <Text style={[styles.value, { color: C.text }, !stacked && styles.inlineValue, valueStyle]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  stacked: { paddingVertical: 4, gap: 2 },
  label: { fontSize: 14 },
  value: { fontSize: 14, ...FONT.medium },
  inlineValue: { flexShrink: 1, textAlign: 'right', marginLeft: SPACING.sm },
});
