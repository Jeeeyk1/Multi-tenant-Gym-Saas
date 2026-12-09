import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { RADIUS, SPACING } from '../../constants/theme';
import { Text } from '../Text';
import { Button } from '../ui';

interface CoachMessageBubbleProps {
  fromCoach: boolean;
  content: string;
  /** A message that didn't go through: shows the reason and a Retry button. */
  failed?: { message: string; onRetry?: () => void; retrying?: boolean };
}

/** One message in the coach chat: the member's on the right in the gym colour, the coach's on the left. */
export function CoachMessageBubble({ fromCoach, content, failed }: CoachMessageBubbleProps) {
  const { theme } = useTheme();
  const C = theme.colors;

  return (
    <View style={[styles.wrap, fromCoach ? styles.left : styles.right]}>
      <View
        style={[
          styles.bubble,
          fromCoach
            ? { backgroundColor: C.surface, borderColor: C.border }
            : { backgroundColor: theme.primary + '1F', borderColor: theme.primary + '55' },
        ]}
        accessible
        accessibilityLabel={`${fromCoach ? 'Coach' : 'You'}: ${content}`}
      >
        <Text style={{ color: C.text }} selectable>
          {content}
        </Text>
      </View>
      {failed ? (
        <View style={styles.failed}>
          <View style={styles.failedRow}>
            <Ionicons name="alert-circle" size={14} color={C.error} />
            <Text variant="caption" style={{ color: C.error, flexShrink: 1 }} accessibilityRole="alert">
              {failed.message}
            </Text>
          </View>
          {failed.onRetry ? (
            <Button
              label="Retry"
              icon="refresh"
              variant="secondary"
              size="compact"
              onPress={failed.onRetry}
              status={failed.retrying ? 'loading' : 'idle'}
              accessibilityHint="Sends this message again"
              testID="coach-retry-button"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { maxWidth: '86%', gap: SPACING.xs },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { borderRadius: RADIUS.lg, borderWidth: 1, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm + 2 },
  failed: { alignItems: 'flex-end', gap: SPACING.xs },
  failedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 2 },
});
