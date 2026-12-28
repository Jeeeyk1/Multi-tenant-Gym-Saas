import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { FONT, SPACING } from '../../constants/theme';
import { useIsLargeText } from '../../hooks/large-text';
import { Text } from '../Text';

const BUTTON_MIN_WIDTH = 64;

interface ModalHeaderProps {
  title: string;
  onCancel: () => void;
  /** e.g. Save, Submit, or "Saving…" while busy. */
  actionLabel: string;
  onAction: () => void;
  /** While the action's request runs: the action does nothing and fades. */
  busy?: boolean;
  /** Cancel does nothing and fades, e.g. while an upload can't be abandoned. */
  cancelDisabled?: boolean;
}

/**
 * Header for a page-sheet form: Cancel, the title and the form's action in one row. At the accessibility sizes the
 * buttons share the top row and the title goes under them, so the action stays on screen.
 */
export function ModalHeader({ title, onCancel, actionLabel, onAction, busy = false, cancelDisabled = false }: ModalHeaderProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const stacked = useIsLargeText();

  const cancel = (
    <Pressable
      onPress={cancelDisabled ? undefined : onCancel}
      style={[styles.button, cancelDisabled && styles.busy]}
      accessibilityRole="button"
      accessibilityState={{ disabled: cancelDisabled }}
    >
      <Text style={[styles.cancel, { color: C.textSecondary }]}>Cancel</Text>
    </Pressable>
  );
  const action = (
    <Pressable
      onPress={busy ? undefined : onAction}
      style={[styles.button, busy && styles.busy]}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
    >
      <Text style={[styles.action, { color: theme.accentText }]}>{actionLabel}</Text>
    </Pressable>
  );
  const heading = (
    <Text style={[styles.title, { color: C.text }]} accessibilityRole="header">
      {title}
    </Text>
  );

  return (
    <View style={[styles.header, { borderBottomColor: C.border }, stacked && styles.stacked]}>
      {stacked ? (
        <>
          <View style={styles.controls}>
            {cancel}
            {action}
          </View>
          {heading}
        </>
      ) : (
        <>
          {cancel}
          {heading}
          {action}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: Platform.OS === 'ios' ? SPACING.lg : SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: SPACING.sm },
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  button: { minWidth: BUTTON_MIN_WIDTH, paddingVertical: 4 },
  busy: { opacity: 0.5 },
  title: { fontSize: 17, ...FONT.semibold },
  cancel: { fontSize: 16 },
  action: { fontSize: 16, ...FONT.semibold, textAlign: 'right' },
});
