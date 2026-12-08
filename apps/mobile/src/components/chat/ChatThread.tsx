/* eslint-disable no-console */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, TextInput, TouchableOpacity, FlatList, StyleSheet, KeyboardAvoidingView, Platform, Alert, Pressable } from 'react-native';
import { Text } from '../Text';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AppLoader } from '../AppLoader';
import { chatService } from '../../services/chat.service';
import { getAccessToken } from '../../services/api';
import { useEquippedBadgesMap } from '../../hooks/badges';
import { BadgeStack } from '../badges/BadgeStack';
import { EquippedBadgesSheet } from '../badges/EquippedBadgesSheet';
import { ScreenHeader, useToast } from '../ui';
import { MessageActionsSheet } from './MessageActionsSheet';
import { CommunityRulesSheet } from './CommunityRulesSheet';
import { ChannelErrorCode, ChatSafetyErrorCode, type ReportReason } from '../../constants/enums';
import { formatApiError } from '../../lib/format-error';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { chatSafetyKeys } from '../../hooks/chat-safety';
import { useInvalidateChannels } from '../../hooks/channels';
import { SPACING, RADIUS, FONT, type ColorPalette } from '../../constants/theme';
import type { ChatMessage, CommunityRules, EquippedBadge } from '../../types';

// Socket.io connects to the server root — strip the /api/v1 REST prefix.
const WS_BASE_URL = (() => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:9001/api/v1';
  try { return new URL(apiUrl).origin; } catch { return 'http://localhost:9001'; }
})();

function MessageBubble({
  msg,
  currentUserId,
  senderBadges,
  onBadgesPress,
  onLongPress,
  hideReply,
}: {
  msg: ChatMessage;
  currentUserId: string;
  senderBadges: EquippedBadge[];
  onBadgesPress: () => void;
  /** Opens report / block for someone else's message. */
  onLongPress: (msg: ChatMessage) => void;
  /** The quoted message is from someone this member blocked. */
  hideReply: boolean;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const isMine = msg.sender.id === currentUserId;
  const time = new Date(msg.sentAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (msg.isDeleted) {
    return (
      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs, isMine && { backgroundColor: theme.primary }]}>
        <Text style={[styles.deletedText, isMine && styles.messageTextMine]}>This message was deleted</Text>
      </View>
    );
  }

  return (
    <View style={[styles.bubbleWrap, isMine && styles.bubbleWrapMine]}>
      {isMine ? (
        senderBadges.length > 0 && (
          <View style={[styles.senderRow, styles.senderRowMine]}>
            <BadgeStack badges={senderBadges} size={16} onPress={onBadgesPress} />
          </View>
        )
      ) : (
        <View style={styles.senderRow}>
          <Text style={styles.senderName}>{msg.sender.fullName}</Text>
          <BadgeStack badges={senderBadges} size={16} onPress={onBadgesPress} />
        </View>
      )}
      <Pressable
        onLongPress={isMine ? undefined : () => onLongPress(msg)}
        delayLongPress={350}
        accessibilityActions={isMine ? undefined : [{ name: 'longpress', label: 'Report or block' }]}
        onAccessibilityAction={isMine ? undefined : () => onLongPress(msg)}
        style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs, isMine && { backgroundColor: theme.primary }]}
      >
        {msg.replyTo && !msg.replyTo.isDeleted && !hideReply && (
          <View style={[styles.replyBanner, { borderLeftColor: theme.primary + '99' }]}>
            <Text style={[styles.replyText, isMine && styles.messageTextMine]} numberOfLines={1}>
              ↩ {msg.replyTo.content}
            </Text>
          </View>
        )}
        <Text style={[styles.messageText, isMine && styles.messageTextMine]}>
          {msg.content}
        </Text>
        <Text style={[styles.timeText, isMine && styles.timeTextMine]}>{time}</Text>
      </Pressable>
    </View>
  );
}

interface ChatThreadProps {
  /** The channel's id; channels are community conversations. */
  conversationId: string;
  title: string;
  onBack: () => void;
  /** Header action, e.g. the channel options button. */
  headerRight?: React.ReactNode;
}

/**
 * A member's view of one channel: history, live messages over the socket, sending, community
 * rules, report and block. General and every other channel use it.
 */
export function ChatThread({ conversationId, title, onBack, headerRight }: ChatThreadProps) {
  const { user, isStaff } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const invalidateChannels = useInvalidateChannels();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const equippedBadgesQ = useEquippedBadgesMap();
  const [badgeOwner, setBadgeOwner] = useState<{ name: string; badges: EquippedBadge[] } | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  // Members accept the community rules before their first post. Staff don't need to.
  const [rules, setRules] = useState<CommunityRules | null>(null);
  const [rulesVisible, setRulesVisible] = useState(false);
  const [acceptingRules, setAcceptingRules] = useState(false);
  // The API leaves blocked people out of history and live messages, but a live reply from
  // someone else can still quote them; those quotes are hidden here.
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());

  const socketRef = useRef<Socket | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const conversationIdRef = useRef<string | null>(null);

  const userId = user?.id;
  const gymId = user?.gymId;
  // Load messages, then connect the socket
  useEffect(() => {
    if (!userId || !gymId) return;

    let mounted = true;
    let joined = false;
    conversationIdRef.current = conversationId;

    const setup = async () => {
      try {
        // 1. Load message history (newest-first from API, reverse for display).
        // The API leaves out messages from people this member blocked.
        const [msgs, rulesView, blocks] = await Promise.all([
          chatService.getMessages(gymId, conversationId, 50),
          // Without the rules the app can't ask; the API still refuses a post if they're required.
          chatService.getRules(gymId).catch(() => null),
          chatService.listBlocks(gymId).catch(() => []),
        ]);
        if (!mounted) return;
        setMessages([...msgs].reverse());
        setRules(rulesView);
        setBlockedIds(new Set(blocks.map((b) => b.userId)));

        // 2. Connect WebSocket
        const token = await getAccessToken();
        if (!mounted) return;

        const socket = io(`${WS_BASE_URL}/chat`, {
          auth: { token },
          transports: ['websocket'],
        });
        socketRef.current = socket;

        console.log('[Chat] Connecting to', `${WS_BASE_URL}/chat`, 'token present:', !!token);

        socket.on('connect', () => {
          console.log('[Chat] Connected! socket.id=', socket.id);
          if (!mounted) { socket.disconnect(); return; }
          setIsConnected(true);
          setError(null);
          socket.emit('join', { conversationId }, (ack: { ok?: boolean; error?: string }) => {
            console.log('[Chat] join ack:', ack);
            if (!ack?.ok) {
              if (mounted && ack?.error === ChannelErrorCode.NOT_CONVERSATION_MEMBER) {
                setError("You're not in this channel any more.");
              }
              return;
            }
            joined = true;
            // Refresh the channel list once the server has the new read time, so its unread count clears.
            socket.emit('conversation.read', { conversationId }, () => {
              void invalidateChannels();
            });
          });
        });

        // Staff approved or declined one of this person's join requests.
        socket.on('channel.request', () => {
          void invalidateChannels();
        });

        socket.on('disconnect', (reason) => {
          console.log('[Chat] Disconnected, reason:', reason);
          if (mounted) setIsConnected(false);
        });

        socket.on('connect_error', (err) => {
          console.warn('[Chat] connect_error:', err.message, err);
          if (mounted) {
            setIsConnected(false);
            setError(`Connection failed: ${err.message}`);
          }
        });

        socket.on('error', (payload: { code: string; message: string }) => {
          console.warn('[Chat] server error event:', payload);
          if (mounted) setError(payload.message);
        });

        socket.on('message.new', (msg: ChatMessage) => {
          if (!mounted) return;
          setMessages((prev) => [...prev, msg]);
          flatListRef.current?.scrollToEnd({ animated: true });
        });

        socket.on('message.deleted', ({ messageId }: { messageId: string }) => {
          if (!mounted) return;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === messageId ? { ...m, isDeleted: true, content: null } : m,
            ),
          );
        });

        socket.on(
          'message.reaction',
          ({
            messageId,
            userId,
            action,
            emoji,
          }: {
            messageId: string;
            userId: string;
            action: 'add' | 'remove';
            emoji: string;
          }) => {
            if (!mounted) return;
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== messageId) return m;
                const reactions =
                  action === 'add'
                    ? [...m.reactions, { emoji, userId }]
                    : m.reactions.filter(
                        (r) => !(r.emoji === emoji && r.userId === userId),
                      );
                return { ...m, reactions };
              }),
            );
          },
        );
      } catch (err: unknown) {
        if (!mounted) return;
        const e = err as { code?: string; message?: string };
        if (e.code === ChannelErrorCode.NOT_CONVERSATION_MEMBER) setError("You're not in this channel.");
        else if (e.code === ChannelErrorCode.CHANNEL_NOT_FOUND || e.code === ChannelErrorCode.CONVERSATION_NOT_FOUND) setError('This channel is no longer available.');
        else setError(e?.message ?? 'Could not load chat');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    setup();

    return () => {
      mounted = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
      conversationIdRef.current = null;
      // Messages that arrived while the channel was open count as read too.
      if (joined) {
        chatService
          .markRead(gymId, conversationId)
          .catch(() => undefined)
          .finally(() => void invalidateChannels());
      }
    };
  }, [userId, gymId, conversationId, invalidateChannels]);

  const needsRules = !isStaff && rules !== null && !rules.accepted;

  const emitMessage = (content: string) => {
    const convId = conversationIdRef.current;
    const socket = socketRef.current;
    if (!content || !convId || !socket?.connected) return;

    setInput('');
    socket.emit(
      'message.send',
      { conversationId: convId, content },
      (ack: { ok?: boolean; message?: ChatMessage; error?: string }) => {
        if (!ack?.error) return;
        setInput(content); // restore input on failure
        if (ack.error === ChatSafetyErrorCode.COMMUNITY_RULES_NOT_ACCEPTED) {
          setRules((prev) => (prev ? { ...prev, accepted: false } : prev));
          setRulesVisible(true);
        } else if (ack.error === ChannelErrorCode.CHANNEL_ARCHIVED) {
          toast.show('This channel was archived. No one can post in it now.', { tone: 'info' });
        }
      },
    );
  };

  const sendMessage = () => {
    if (needsRules) {
      setRulesVisible(true);
      return;
    }
    emitMessage(input.trim());
  };

  const acceptRules = async () => {
    if (!user || !rules) return;
    setAcceptingRules(true);
    try {
      const accepted = await chatService.acceptRules(user.gymId, rules.version);
      setRules(accepted);
      setRulesVisible(false);
      // Send what they were about to post.
      emitMessage(input.trim());
    } catch (err: unknown) {
      const e = err as { code?: string };
      if (e.code === ChatSafetyErrorCode.RULES_OUTDATED) {
        // The rules changed while the sheet was open: show the new ones.
        const latest = await chatService.getRules(user.gymId).catch(() => null);
        if (latest) setRules(latest);
        toast.show('The rules were updated. Please read them again.', { tone: 'info' });
      } else {
        toast.show(formatApiError(err, 'Could not save. Try again.'), { tone: 'error' });
      }
    } finally {
      setAcceptingRules(false);
    }
  };

  const reloadHistory = useCallback(async () => {
    const convId = conversationIdRef.current;
    if (!user || !convId) return;
    try {
      const [msgs, blocks] = await Promise.all([
        chatService.getMessages(user.gymId, convId, 50),
        chatService.listBlocks(user.gymId),
      ]);
      setMessages([...msgs].reverse());
      setBlockedIds(new Set(blocks.map((b) => b.userId)));
    } catch {
      // Keep what's on screen; the next visit loads it again.
    }
  }, [user]);

  // Coming back from Profile → Blocked people: an unblock there brings their messages back.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current) void reloadHistory();
      focusedOnce.current = true;
    }, [reloadHistory]),
  );

  const reportMessage = async (msg: ChatMessage, reason: ReportReason) => {
    if (!user) return;
    try {
      await chatService.reportMessage(user.gymId, msg.id, reason);
      toast.show('Thanks for reporting. Gym staff will review it.');
    } catch (err: unknown) {
      const e = err as { code?: string };
      if (e.code === ChatSafetyErrorCode.MESSAGE_NOT_FOUND) toast.show('That message was already removed.', { tone: 'info' });
      else toast.show(formatApiError(err, 'Could not send the report. Try again.'), { tone: 'error' });
    }
  };

  const unblock = async (userId: string, name: string) => {
    if (!user) return;
    try {
      await chatService.unblock(user.gymId, userId);
      toast.show(`Unblocked ${name}`);
      void queryClient.invalidateQueries({ queryKey: chatSafetyKeys.blocks(user.gymId) });
      await reloadHistory();
    } catch (err: unknown) {
      toast.show(formatApiError(err, 'Could not unblock. Try again.'), { tone: 'error' });
    }
  };

  const confirmBlock = (msg: ChatMessage) => {
    const { id: blockedId, fullName } = msg.sender;
    Alert.alert(
      `Block ${fullName}?`,
      `You won't see their messages in chat. They aren't told. You can unblock them from Profile.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            if (!user) return;
            try {
              await chatService.block(user.gymId, blockedId);
              // The API hides them from now on; drop what's already on screen.
              setMessages((prev) => prev.filter((m) => m.sender.id !== blockedId));
              setBlockedIds((prev) => new Set(prev).add(blockedId));
              void queryClient.invalidateQueries({ queryKey: chatSafetyKeys.blocks(user.gymId) });
              toast.show(`Blocked ${fullName}`, { action: { label: 'Undo', onPress: () => unblock(blockedId, fullName) } });
            } catch (err: unknown) {
              toast.show(formatApiError(err, 'Could not block. Try again.'), { tone: 'error' });
            }
          },
        },
      ],
    );
  };

  const header = (
    <View style={styles.header}>
      <ScreenHeader
        title={title}
        subtitle={isLoading ? undefined : isConnected ? 'Online' : 'Connecting…'}
        onBack={onBack}
        right={headerRight}
      />
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          <AppLoader />
        </View>
      </View>
    );
  }

  if (error && messages.length === 0) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {header}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => (
          <MessageBubble
            msg={item}
            currentUserId={user?.id ?? ''}
            senderBadges={equippedBadgesQ.data?.get(item.sender.id) ?? []}
            onBadgesPress={() =>
              setBadgeOwner({ name: item.sender.fullName, badges: equippedBadgesQ.data?.get(item.sender.id) ?? [] })
            }
            onLongPress={setActionMessage}
            hideReply={Boolean(item.replyTo?.sender?.id && blockedIds.has(item.replyTo.sender.id))}
          />
        )}
        contentContainerStyle={styles.messageList}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: false })
        }
        ListEmptyComponent={
          <View style={styles.emptyChat}>
            <Text style={styles.emptyChatText}>
              No messages yet. Be the first to say hi!
            </Text>
          </View>
        }
      />

      {error && messages.length > 0 && (
        <View style={styles.inlineError}>
          <Text style={styles.inlineErrorText}>{error}</Text>
        </View>
      )}

      <View style={[styles.inputBar, { paddingBottom: SPACING.sm + insets.bottom }]}>
        <TextInput
          style={styles.inputField}
          placeholder={`Message ${title}…`}
          placeholderTextColor={C.textMuted}
          value={input}
          onChangeText={setInput}
          multiline
          maxLength={1000}
          returnKeyType="default"
        />
        <TouchableOpacity
          style={[styles.sendBtn, { backgroundColor: theme.primary }, (!input.trim() || !isConnected) && styles.sendBtnDisabled]}
          onPress={sendMessage}
          disabled={!input.trim() || !isConnected}
          activeOpacity={0.8}
        >
          <Text style={styles.sendIcon}>↑</Text>
        </TouchableOpacity>
      </View>

      <EquippedBadgesSheet
        ownerName={badgeOwner?.name ?? null}
        badges={badgeOwner?.badges ?? []}
        onClose={() => setBadgeOwner(null)}
      />

      <MessageActionsSheet
        message={actionMessage}
        onClose={() => setActionMessage(null)}
        onReport={reportMessage}
        onBlock={confirmBlock}
      />

      <CommunityRulesSheet
        visible={rulesVisible}
        rules={rules}
        accepting={acceptingRules}
        onAccept={acceptRules}
        onClose={() => setRulesVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C: ColorPalette, onPrimary: string) => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  centered: {
    flex: 1,
    backgroundColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  errorText: { color: C.error, fontSize: 14, textAlign: 'center' },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
  },
  messageList: { padding: SPACING.md, gap: SPACING.sm, flexGrow: 1 },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: SPACING.xxl,
  },
  emptyChatText: {
    color: C.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  bubbleWrap: { alignItems: 'flex-start', marginBottom: SPACING.sm },
  bubbleWrapMine: { alignItems: 'flex-end' },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
    marginLeft: 4,
  },
  senderRowMine: { marginLeft: 0, marginRight: 4 },
  senderName: {
    fontSize: 11,
    color: C.textMuted,
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.card,
  },
  bubbleMine: { backgroundColor: C.primary },
  bubbleTheirs: { backgroundColor: C.card },
  messageText: { fontSize: 14, color: C.text, lineHeight: 20 },
  messageTextMine: { color: onPrimary },
  timeText: { fontSize: 10, color: C.textMuted, marginTop: 4, textAlign: 'right' },
  timeTextMine: { color: onPrimary, opacity: 0.7 },
  deletedText: { fontSize: 13, color: C.textMuted, fontStyle: 'italic' },
  replyBanner: {
    borderLeftWidth: 2,
    borderLeftColor: C.primaryLight,
    paddingLeft: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  replyText: { fontSize: 11, color: C.textSecondary },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: SPACING.sm,
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.surface,
  },
  inputField: {
    flex: 1,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    color: C.text,
    fontSize: 14,
    maxHeight: 100,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.control,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendIcon: { fontSize: 18, color: onPrimary, ...FONT.bold },
  inlineError: {
    backgroundColor: C.errorBg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: C.error,
  },
  inlineErrorText: { color: C.error, fontSize: 12, textAlign: 'center' },
});
