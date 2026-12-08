import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { Text } from '../Text';
import { PressableScale, Sheet } from '../ui';
import { memberCountLabel } from './channel-labels';
import type { ChannelView } from '../../types';

interface ChannelOptionsSheetProps {
  /** The channel whose options are open; null closes the sheet. */
  channel: ChannelView | null;
  onClose: () => void;
  onLeave: (channel: ChannelView) => void;
}

/** About a channel, with Leave. General can't be left, so it has no options button. */
export function ChannelOptionsSheet({ channel, onClose, onLeave }: ChannelOptionsSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;

  return (
    <Sheet visible={channel !== null} onClose={onClose} title={channel?.name}>
      {channel ? (
        <View style={styles.list}>
          <Text style={[styles.meta, { color: C.textSecondary }]}>
            {channel.description ? `${channel.description}\n` : ''}
            {memberCountLabel(channel.memberCount)}
          </Text>
          <PressableScale
            onPress={() => {
              onClose();
              onLeave(channel);
            }}
            style={[styles.option, { backgroundColor: C.background }]}
            accessibilityRole="button"
            accessibilityLabel="Leave channel"
            testID="channel-leave-button"
          >
            <Ionicons name="exit-outline" size={20} color={C.error} />
            <Text style={[styles.optionText, { color: C.error }]}>Leave channel</Text>
          </PressableScale>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  meta: { fontSize: 13, lineHeight: 19, marginBottom: SPACING.xs },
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
