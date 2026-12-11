import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { ReportReason } from '../../constants/enums';
import { Text } from '../Text';
import { PressableScale, Sheet } from '../ui';
import type { ChatMessage } from '../../types';

const REASON_LABELS: Record<ReportReason, string> = {
  [ReportReason.SPAM]: 'Spam or scam',
  [ReportReason.HARASSMENT]: 'Harassment or bullying',
  [ReportReason.HATE]: 'Hate speech',
  [ReportReason.SEXUAL]: 'Sexual content',
  [ReportReason.VIOLENCE]: 'Violence or threats',
  [ReportReason.OTHER]: 'Something else',
};

interface MessageActionsSheetProps {
  /** The message whose options are open; null closes the sheet. */
  message: ChatMessage | null;
  /** The member's own message, which they can delete (and can't report). */
  isMine: boolean;
  onClose: () => void;
  onReport: (message: ChatMessage, reason: ReportReason) => void;
  onBlock: (message: ChatMessage) => void;
  /** Asks for confirmation, then deletes. */
  onDelete: (message: ChatMessage) => void;
}

/**
 * Options for a chat message. Your own: delete it. Someone else's: report it (pick a reason) or
 * block its sender.
 */
export function MessageActionsSheet({ message, isMine, onClose, onReport, onBlock, onDelete }: MessageActionsSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const [step, setStep] = useState<'menu' | 'report'>('menu');

  useEffect(() => {
    if (message) setStep('menu');
  }, [message]);

  const option = (
    icon: React.ComponentProps<typeof Ionicons>['name'],
    label: string,
    onPress: () => void,
    destructive = false,
  ) => (
    <PressableScale
      key={label}
      onPress={onPress}
      style={[styles.option, { backgroundColor: C.background }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={destructive ? C.error : theme.primary} />
      <Text style={[styles.optionText, { color: destructive ? C.error : C.text }]}>{label}</Text>
    </PressableScale>
  );

  const name = message?.sender.fullName ?? '';

  return (
    <Sheet
      visible={message !== null}
      onClose={onClose}
      title={step === 'report' ? 'Why are you reporting this?' : undefined}
    >
      {message ? (
        isMine ? (
          <View style={styles.list}>
            {message.content ? (
              <Text style={[styles.preview, { color: C.textSecondary }]} numberOfLines={2}>
                {message.content}
              </Text>
            ) : null}
            {option('trash-outline', 'Delete message', () => {
              onClose();
              onDelete(message);
            }, true)}
          </View>
        ) : step === 'menu' ? (
          <View style={styles.list}>
            {message.content ? (
              <Text style={[styles.preview, { color: C.textSecondary }]} numberOfLines={2}>
                {name}: {message.content}
              </Text>
            ) : null}
            {option('flag-outline', 'Report message', () => setStep('report'))}
            {option('ban-outline', `Block ${name}`, () => {
              onClose();
              onBlock(message);
            }, true)}
          </View>
        ) : (
          <View style={styles.list}>
            <Text style={[styles.preview, { color: C.textSecondary }]}>
              Gym staff will review it. {name} won&apos;t know who reported it.
            </Text>
            {Object.values(ReportReason).map((reason) =>
              option('chevron-forward-outline', REASON_LABELS[reason], () => {
                onClose();
                onReport(message, reason);
              }),
            )}
          </View>
        )
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  preview: { fontSize: 13, marginBottom: SPACING.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    minHeight: 52,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  optionText: { fontSize: 15, ...FONT.semibold },
});
