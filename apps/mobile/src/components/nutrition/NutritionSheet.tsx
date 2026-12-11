import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { Icon } from '../ui';
import { useIsLargeText } from '../../hooks/large-text';

interface NutritionSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Shows a back chevron (e.g. to go back to a menu step). */
  onBack?: () => void;
  /** False while a request can't be abandoned: no close button, and back and backdrop taps do nothing. */
  closable?: boolean;
  children: ReactNode;
}

/** The slide-up sheet the nutrition screen's add and edit flows share: header, close, keyboard-aware scroll. */
export function NutritionSheet({ visible, title, onClose, onBack, closable = true, children }: NutritionSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  // At the accessibility sizes the title gets the full width (no mid-word breaks) and scrolls with the content,
  // so it doesn't take up most of the sheet while the keyboard is open.
  const largeText = useIsLargeText();
  const heading = (
    <Text variant="h2" style={[!largeText && styles.title, { color: C.text }]} accessibilityRole="header">
      {title}
    </Text>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={closable ? onClose : () => undefined}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closable ? onClose : undefined} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: C.background }]}>
          <View style={[styles.grabber, { backgroundColor: C.border }]} />
          <View style={styles.header}>
            {onBack ? (
              <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10}>
                <Icon name="chevron-back" size={24} color={C.text} />
              </Pressable>
            ) : null}
            {largeText ? <View style={styles.spacer} /> : heading}
            {closable && (
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
                <Icon name="close" size={24} color={C.textSecondary} />
              </Pressable>
            )}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {largeText && heading}
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', paddingBottom: 28 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  title: { flex: 1 },
  spacer: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 12 },
});
