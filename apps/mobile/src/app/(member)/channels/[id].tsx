import React, { useState } from 'react';
import { Alert, Keyboard, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';
import { PressableScale, useToast } from '../../../components/ui';
import { ChatThread } from '../../../components/chat/ChatThread';
import { ChannelOptionsSheet } from '../../../components/chat/ChannelOptionsSheet';
import { useChannels, useLeaveChannel } from '../../../hooks/channels';
import { formatApiError } from '../../../lib/format-error';
import type { ChannelView } from '../../../types';

/** One channel's chat, opened from the Chat tab. `name` shows until the channel list has loaded. */
export default function ChannelScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { theme } = useTheme();
  const channel = useChannels().data?.find((c) => c.id === id);
  const leave = useLeaveChannel();
  const [optionsFor, setOptionsFor] = useState<ChannelView | null>(null);

  const confirmLeave = (target: ChannelView) => {
    Alert.alert(
      `Leave ${target.name}?`,
      target.requiresApproval
        ? "You'll stop getting its messages. To come back, you'll need to ask to join again."
        : "You'll stop getting its messages. You can join again from Browse channels.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () =>
            leave.mutate(target.id, {
              onSuccess: () => {
                router.back();
                toast.show(`You left ${target.name}`);
              },
              onError: (err) => toast.show(formatApiError(err, 'Could not leave. Try again.'), { tone: 'error' }),
            }),
        },
      ],
    );
  };

  const optionsButton =
    channel && !channel.isDefault ? (
      <PressableScale
        onPress={() => {
          // The sheet would open behind the keyboard.
          Keyboard.dismiss();
          setOptionsFor(channel);
        }}
        style={styles.headerAction}
        accessibilityRole="button"
        accessibilityLabel="Channel options"
        testID="channel-options-button"
      >
        <Ionicons name="ellipsis-horizontal" size={22} color={theme.colors.text} />
      </PressableScale>
    ) : undefined;

  return (
    <>
      <ChatThread
        conversationId={id}
        title={channel?.name ?? name ?? 'Chat'}
        onBack={() => router.back()}
        headerRight={optionsButton}
      />
      <ChannelOptionsSheet channel={optionsFor} onClose={() => setOptionsFor(null)} onLeave={confirmLeave} />
    </>
  );
}

const styles = StyleSheet.create({
  headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
