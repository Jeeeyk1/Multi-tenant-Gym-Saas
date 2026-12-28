import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, FlatList, ScrollView, StyleSheet, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { AppLoader } from '../../components/AppLoader';
import { chatService } from '../../services/chat.service';
import { connectChatSocket, isSessionEnded, type ChatConnection } from '../../services/chat-socket';
import { STAFF_COLORS as COLORS, SPACING, RADIUS, FONT } from '../../constants/theme';
import { Icon, useToast } from '../../components/ui';
import { formatApiError } from '../../lib/format-error';
import { useEquippedBadgesMap } from '../../hooks/badges';
import { BadgeStack } from '../../components/badges/BadgeStack';
import { unreadBadgeLabel } from '../../components/chat/channel-labels';
import { useChannels, useInvalidateChannels } from '../../hooks/channels';
import { EquippedBadgesSheet } from '../../components/badges/EquippedBadgesSheet';
import type { ChatMessage, EquippedBadge } from '../../types';
import { withStaffPermission } from '../../components/StaffPermissionGate';
import { Permission } from '../../constants/enums';

/** How long to wait for the server to answer a send before telling the person it didn't go through. */
const SEND_TIMEOUT_MS = 10_000;

function MessageBubble({
  msg,
  currentUserId,
  senderBadges,
  onBadgesPress,
  onDelete,
}: {
  msg: ChatMessage;
  currentUserId: string;
  senderBadges: EquippedBadge[];
  onBadgesPress: () => void;
  onDelete: (msg: ChatMessage) => void;
}) {
  const isMine = msg.sender.id === currentUserId;
  const time = new Date(msg.sentAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  if (msg.isDeleted) {
    return (
      <View style={[styles.bubbleWrap, isMine && styles.bubbleWrapMine]}>
        <View style={[styles.bubble, styles.bubbleDeleted]}>
          <Text style={styles.deletedText}>This message was deleted</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.bubbleWrap, isMine && styles.bubbleWrapMine]}>
      <View style={[styles.senderRow, isMine && styles.senderRowMine]}>
        {!isMine && <Text style={styles.senderName}>{msg.sender.fullName}</Text>}
        <BadgeStack badges={senderBadges} size={16} onPress={onBadgesPress} />
      </View>
      <TouchableOpacity
        activeOpacity={0.8}
        onLongPress={() => onDelete(msg)}
        style={[styles.bubble, isMine ? [styles.bubbleMine, { backgroundColor: COLORS.primary }] : styles.bubbleTheirs]}
      >
        <Text style={[styles.messageText, isMine && styles.messageTextMine]}>{msg.content}</Text>
        <Text style={[styles.timeText, isMine && styles.timeTextMine]}>{time}</Text>
      </TouchableOpacity>
    </View>
  );
}

function StaffChatScreen() {
  const toast = useToast();
  const router = useRouter();
  const { user } = useAuth();
  // Moderators can read and post in every channel without joining. Creating channels and answering
  // join requests stay on the web.
  const channelsQ = useChannels();
  const invalidateChannels = useInvalidateChannels();
  const channels = channelsQ.data ?? [];
  const [pickedId, setPickedId] = useState<string | null>(null);
  // General (first in the list) until staff pick another; back to General if the picked one is archived.
  const conversationId = channels.find((c) => c.id === pickedId)?.id ?? channels[0]?.id ?? null;

  const equippedBadgesQ = useEquippedBadgesMap();
  const [badgeOwner, setBadgeOwner] = useState<{ name: string; badges: EquippedBadge[] } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connectionRef = useRef<ChatConnection | null>(null);
  const listRef = useRef<FlatList>(null);
  const conversationIdRef = useRef<string | null>(null);

  const userId = user?.id;
  const gymId = user?.gymId;
  useEffect(() => {
    if (!userId || !gymId || !conversationId) return;
    let mounted = true;
    conversationIdRef.current = conversationId;

    const setup = async () => {
      try {
        const msgs = await chatService.getMessages(gymId, conversationId, 50);
        if (!mounted) return;
        setMessages([...msgs].reverse());

        if (!mounted) return;

        // Reconnects with a fresh token when the server closes the socket.
        const connection = connectChatSocket({
          onGiveUp: () => {
            if (mounted) setError('Lost the connection to chat. Leave this screen and open it again.');
          },
        });
        connectionRef.current = connection;
        const { socket } = connection;

        socket.on('connect', () => {
          if (!mounted) { socket.disconnect(); return; }
          setIsConnected(true);
          setError(null);
          socket.emit('join', { conversationId }, (ack: { ok?: boolean }) => {
            if (!ack?.ok) return;
            socket.emit('conversation.read', { conversationId }, () => {
              void invalidateChannels();
            });
          });
        });
        socket.on('disconnect', () => { if (mounted) setIsConnected(false); });
        socket.on('connect_error', (err) => {
          if (mounted) { setIsConnected(false); setError(`Connection failed: ${err.message}`); }
        });
        socket.on('message.new', (msg: ChatMessage) => {
          if (!mounted) return;
          setMessages((prev) => [...prev, msg]);
          listRef.current?.scrollToEnd({ animated: true });
        });
        socket.on('message.deleted', ({ messageId }: { messageId: string }) => {
          if (!mounted) return;
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, isDeleted: true, content: null } : m)),
          );
        });
      } catch (err: unknown) {
        if (mounted) setError((err as { message?: string })?.message ?? 'Could not load chat');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    setup();
    return () => {
      mounted = false;
      connectionRef.current?.close();
      connectionRef.current = null;
      conversationIdRef.current = null;
    };
  }, [userId, gymId, conversationId, invalidateChannels]);

  const switchChannel = (channelId: string) => {
    if (channelId === conversationId) return;
    setMessages([]);
    setIsLoading(true);
    setError(null);
    setPickedId(channelId);
  };

  const sendMessage = () => {
    const content = input.trim();
    const convId = conversationIdRef.current;
    const connection = connectionRef.current;
    if (!content || !convId) return;
    if (!connection?.socket.connected) {
      toast.show('Not connected. Try again in a moment.', { tone: 'error' });
      return;
    }
    setInput('');
    connection.socket
      .timeout(SEND_TIMEOUT_MS)
      .emit('message.send', { conversationId: convId, content }, (err: Error | null, ack?: { error?: string; message?: unknown }) => {
        if (!err && !ack?.error) return;
        // Not sent: the text goes back in the box, and the person is told why.
        setInput(content);
        if (err) {
          toast.show("Your message wasn't sent: no answer from the server. Try again.", { tone: 'error' });
        } else if (connection.handleAckError(ack?.error)) {
          if (!isSessionEnded(ack?.error)) toast.show('Reconnecting to chat. Send your message again in a moment.', { tone: 'info' });
        } else {
          const reason = typeof ack?.message === 'string' && ack.message ? ack.message : 'Try again.';
          toast.show(`Your message wasn't sent. ${reason}`, { tone: 'error' });
        }
      });
  };

  const confirmDelete = (msg: ChatMessage) => {
    if (msg.isDeleted) return;
    Alert.alert('Delete message', `Remove this message from ${msg.sender.fullName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const convId = conversationIdRef.current;
          if (!user || !convId) return;
          try {
            await chatService.deleteMessage(user.gymId, convId, msg.id);
            toast.show('Message deleted');
          } catch (err: unknown) {
            toast.show(formatApiError(err, 'Failed to delete message'), { tone: 'error' });
          }
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          <Text style={styles.screenTitle}>Community chat</Text>
          <View style={[styles.statusDot, { backgroundColor: isConnected ? COLORS.success : COLORS.textMuted }]} />
        </View>
      </View>

      {channels.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
          style={styles.chipsScroll}
        >
          {channels.map((channel) => {
            const active = channel.id === conversationId;
            return (
              <TouchableOpacity
                key={channel.id}
                onPress={() => switchChannel(channel.id)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={
                  channel.unreadCount > 0 ? `${channel.name}, ${channel.unreadCount} unread` : channel.name
                }
                testID={`staff-chat-channel-${channel.id}`}
                style={[styles.chip, active ? { backgroundColor: COLORS.primary, borderColor: COLORS.primary } : null]}
              >
                <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
                  {channel.name}
                  {channel.unreadCount > 0 && !active ? (
                    <Text style={styles.chipCount}> {unreadBadgeLabel(channel.unreadCount)}</Text>
                  ) : null}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      {channelsQ.isError ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>Couldn&apos;t load channels.</Text>
          <TouchableOpacity onPress={() => channelsQ.refetch()} style={styles.retryBtn} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : isLoading ? (
        <View style={styles.centered}>
          <AppLoader />
        </View>
      ) : error && messages.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <MessageBubble
              msg={item}
              currentUserId={user?.id ?? ''}
              senderBadges={equippedBadgesQ.data?.get(item.sender.id) ?? []}
              onBadgesPress={() =>
                setBadgeOwner({ name: item.sender.fullName, badges: equippedBadgesQ.data?.get(item.sender.id) ?? [] })
              }
              onDelete={confirmDelete}
            />
          )}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={<Text style={styles.hint}>Long-press a message to delete it.</Text>}
        />
      )}

      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Message…"
          placeholderTextColor={COLORS.textMuted}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendBtn, { backgroundColor: COLORS.primary }, (!input.trim() || !isConnected) && styles.sendBtnDisabled]}
          onPress={sendMessage}
          disabled={!input.trim() || !isConnected}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !input.trim() || !isConnected }}
        >
          <Icon name="arrow-up" size={20} color={COLORS.onPrimary} />
        </TouchableOpacity>
      </View>

      <EquippedBadgesSheet
        ownerName={badgeOwner?.name ?? null}
        badges={badgeOwner?.badges ?? []}
        onClose={() => setBadgeOwner(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 52 : SPACING.lg,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  // 44pt tap target; pulled left so the arrow lines up with the content edge.
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, marginRight: -6 },
  headerTitle: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  // Shrinks, so a long title wraps beside the back button instead of running off the screen.
  screenTitle: { flexShrink: 1, fontSize: 22, color: COLORS.text, ...FONT.bold },
  statusDot: { width: 8, height: 8, borderRadius: 4 },

  // flexShrink 0: a long message list otherwise squeezes the row and clips the chip labels.
  chipsScroll: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  chipsRow: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, gap: SPACING.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipText: { fontSize: 13, color: COLORS.textSecondary, ...FONT.semibold },
  chipTextActive: { color: COLORS.onPrimary },
  chipCount: { color: COLORS.primary, ...FONT.semibold },
  retryBtn: { marginTop: SPACING.md, minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.lg },
  retryText: { color: COLORS.primary, fontSize: 14, ...FONT.semibold },

  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  errorText: { color: COLORS.error, fontSize: 14, textAlign: 'center' },
  listContent: { padding: SPACING.lg, gap: SPACING.sm },
  hint: { fontSize: 12, color: COLORS.textMuted, ...FONT.regular, textAlign: 'center', marginBottom: SPACING.sm },

  bubbleWrap: { maxWidth: '82%', alignSelf: 'flex-start', gap: 2 },
  bubbleWrapMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  senderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: SPACING.sm },
  senderRowMine: { justifyContent: 'flex-end' },
  senderName: { fontSize: 12, color: COLORS.textMuted, ...FONT.medium },
  bubble: { borderRadius: RADIUS.lg, paddingHorizontal: SPACING.md, paddingVertical: 8 },
  bubbleTheirs: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  bubbleMine: {},
  bubbleDeleted: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, opacity: 0.6 },
  messageText: { fontSize: 14, color: COLORS.text, ...FONT.regular },
  messageTextMine: { color: COLORS.onPrimary },
  timeText: { fontSize: 10, color: COLORS.textMuted, marginTop: 2, alignSelf: 'flex-end' },
  timeTextMine: { color: COLORS.onPrimary + '99' },
  deletedText: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 14,
    ...FONT.regular,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled: { opacity: 0.4 },
});

export default withStaffPermission(Permission.CHAT_MANAGE, 'Community chat', StaffChatScreen);
