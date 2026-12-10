import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../../components/Text';
import { Button, EmptyState, PressableScale, ScreenHeader, Skeleton, useToast } from '../../../components/ui';
import { CoachMessageBubble } from '../../../components/coach/CoachMessageBubble';
import { CoachTypingIndicator } from '../../../components/coach/CoachTypingIndicator';
import { CoachConversationSheet } from '../../../components/coach/CoachConversationSheet';
import { confirmDeleteChat } from '../../../components/coach/confirm-delete-chat';
import { HealthDataOffNote } from '../../../components/ai/HealthDataOffNote';
import {
  COACH_LOW_ALLOWANCE,
  COACH_MESSAGE_MAX_LENGTH,
  COACH_SUGGESTIONS,
  allowanceLine,
  coachErrorMessage,
  isCoachLimitError,
  limitResetsAt,
} from '../../../components/coach/coach-copy';
import { useTheme } from '../../../context/ThemeContext';
import {
  useCoachAllowance,
  useCoachMessages,
  useDeleteCoachConversation,
  useRenameCoachConversation,
  useSendCoachMessage,
} from '../../../hooks/coach';
import { formatApiError, isRetryableError } from '../../../lib/format-error';
import { formatResetDay } from '../../../lib/member-ai-errors';
import { isUuid } from '../../../lib/client-id';
import { AiCoachErrorCode, AiCoachRole, MemberAiErrorCode } from '../../../constants/enums';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../../constants/theme';
import type { CoachConversation, CoachMessage } from '../../../types';

const NEW_CHAT = 'new';

/** A message that is on its way, or that failed and can be sent again. */
interface PendingMessage {
  text: string;
  error?: string;
  retryable?: boolean;
}

type Row = { kind: 'message'; message: CoachMessage } | { kind: 'pending'; pending: PendingMessage } | { kind: 'typing' };

/** One chat with the AI coach (`id` is a chat id, or "new" to start one). */
export default function CoachChatScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const params = useLocalSearchParams<{ id: string }>();
  const [conversationId, setConversationId] = useState<string | null>(
    params.id && params.id !== NEW_CHAT && isUuid(params.id) ? params.id : null,
  );

  const { query: messagesQ, messages, conversation } = useCoachMessages(conversationId);
  const send = useSendCoachMessage();
  const rename = useRenameCoachConversation();
  const remove = useDeleteCoachConversation();
  const allowance = useCoachAllowance();

  const [input, setInput] = useState('');
  const [pending, setPending] = useState<PendingMessage | null>(null);
  // Set by a limit error, so the composer pauses even if the allowance couldn't be loaded.
  const [limit, setLimit] = useState<{ code: string; resetsAt?: string } | null>(null);
  const limitCode = limit?.code ?? null;
  const [options, setOptions] = useState<CoachConversation | null>(null);
  const listRef = useRef<FlatList<Row>>(null);

  const paused = limitCode !== null || allowance.remaining === 0;
  const sending = send.isPending;
  const notFound = (messagesQ.error as { code?: string } | null)?.code === AiCoachErrorCode.COACH_CONVERSATION_NOT_FOUND;
  const memberLimit = allowance.remaining === 0 || limitCode === MemberAiErrorCode.MEMBER_AI_LIMIT_REACHED;
  const gymPaused = limitCode === MemberAiErrorCode.GYM_AI_ALLOWANCE_EXCEEDED && !memberLimit;
  const gymBack = gymPaused ? formatResetDay(limit?.resetsAt) : null;
  const line =
    limitCode === MemberAiErrorCode.MEMBERSHIP_NOT_ACTIVE
      ? 'Your membership has expired, so the coach is paused.'
      : gymPaused
        ? `Your gym's AI features are paused for now.${gymBack ? ` They come back on ${gymBack}.` : ''}`
        : allowanceLine(memberLimit ? 0 : allowance.remaining, allowance.resetsAt ?? limit?.resetsAt);
  const low = allowance.remaining !== undefined && allowance.remaining <= COACH_LOW_ALLOWANCE;

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = messages.map((message) => ({ kind: 'message', message }));
    if (pending) list.push({ kind: 'pending', pending });
    if (sending) list.push({ kind: 'typing' });
    return list;
  }, [messages, pending, sending]);

  useEffect(() => {
    if (rows.length > 0) requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, [rows.length]);

  const submit = (text: string) => {
    const message = text.trim();
    if (!message || sending || paused) return;
    setPending({ text: message });
    setInput('');
    send.mutate(
      { message, conversationId: conversationId ?? undefined },
      {
        onSuccess: (result) => {
          setPending(null);
          if (!conversationId) {
            setConversationId(result.conversation.id);
            router.setParams({ id: result.conversation.id });
          }
        },
        onError: (err) => {
          const code = (err as { code?: string }).code;
          if (code === AiCoachErrorCode.COACH_CONVERSATION_NOT_FOUND) {
            toast.show('This chat was deleted.', { tone: 'info' });
            router.back();
            return;
          }
          const pause = isCoachLimitError(err);
          if (pause && code) setLimit({ code, resetsAt: limitResetsAt(err) });
          setPending({
            text: message,
            error: coachErrorMessage(err),
            retryable: !pause && isRetryableError(err),
          });
        },
      },
    );
  };

  const handleRename = (target: CoachConversation, title: string) =>
    rename.mutate(
      { id: target.id, title },
      {
        onSuccess: () => {
          setOptions(null);
          toast.show('Chat renamed');
        },
        onError: (err) => toast.show(formatApiError(err, 'Could not rename the chat. Try again.'), { tone: 'error' }),
      },
    );

  const handleDelete = (target: CoachConversation) =>
    confirmDeleteChat(target.title, () =>
      remove.mutate(target.id, {
        onSuccess: () => {
          toast.show('Chat deleted');
          router.back();
        },
        onError: (err) => toast.show(formatApiError(err, 'Could not delete the chat. Try again.'), { tone: 'error' }),
      }),
    );

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === 'typing') return <CoachTypingIndicator />;
    if (item.kind === 'pending') {
      const { text, error, retryable } = item.pending;
      return (
        <CoachMessageBubble
          fromCoach={false}
          content={text}
          failed={error ? { message: error, onRetry: retryable ? () => submit(text) : undefined, retrying: sending } : undefined}
        />
      );
    }
    return <CoachMessageBubble fromCoach={item.message.role === AiCoachRole.ASSISTANT} content={item.message.content} />;
  };

  // Scrolls when the keyboard leaves too little room, and a tap or drag outside the input closes the keyboard.
  const intro = (
    <ScrollView
      contentContainerStyle={styles.intro}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
      testID="coach-intro"
    >
      <View style={[styles.introIcon, { backgroundColor: theme.primary + '1F' }]}>
        <Ionicons name="sparkles" size={26} color={theme.primary} />
      </View>
      <Text variant="h3" style={{ color: C.text, textAlign: 'center' }} accessibilityRole="header">
        Ask your coach
      </Text>
      <Text variant="label" style={styles.introText}>
        Training, food, recovery and your own progress. Your coach doesn&apos;t give medical advice: for pain or a
        medical condition, see a professional.
      </Text>
      <HealthDataOffNote what="your coach doesn't" style={styles.introText} testID="coach-health-data-note" />
      <View style={styles.suggestions}>
        {COACH_SUGGESTIONS.map((q) => (
          <PressableScale
            key={q}
            onPress={() => submit(q)}
            disabled={paused || sending}
            style={[styles.suggestion, { backgroundColor: C.surface, borderColor: C.border }]}
            accessibilityRole="button"
            accessibilityLabel={`Ask: ${q}`}
          >
            <Text variant="label" style={{ color: C.textSecondary }}>
              {q}
            </Text>
          </PressableScale>
        ))}
      </View>
    </ScrollView>
  );

  const renderBody = () => {
    if (conversationId && messagesQ.isLoading) {
      return (
        <View style={styles.list}>
          <Skeleton height={56} radius={RADIUS.lg} />
          <Skeleton height={96} radius={RADIUS.lg} />
          <Skeleton height={56} radius={RADIUS.lg} />
        </View>
      );
    }
    if (notFound) {
      return (
        <EmptyState
          icon="chatbubbles-outline"
          title="This chat is gone"
          message="It was deleted, or it's older than 90 days."
          action={{ label: 'Back to chats', onPress: () => router.back() }}
        />
      );
    }
    if (conversationId && messagesQ.isError && messages.length === 0) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load this chat"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => messagesQ.refetch() }}
        />
      );
    }
    if (rows.length === 0) return intro;
    return (
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row, i) => (row.kind === 'message' ? row.message.id : `${row.kind}-${i}`)}
        renderItem={renderRow}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={
          messagesQ.hasNextPage ? (
            <Button
              label="Load earlier messages"
              variant="ghost"
              size="compact"
              onPress={() => messagesQ.fetchNextPage()}
              status={messagesQ.isFetchingNextPage ? 'loading' : 'idle'}
              testID="coach-load-earlier"
            />
          ) : null
        }
        showsVerticalScrollIndicator={false}
      />
    );
  };

  const canSend = input.trim().length > 0 && !sending && !paused;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={conversation?.title ?? 'New chat'}
        subtitle="AI coach"
        onBack={() => router.back()}
        right={
          conversation ? (
            <PressableScale
              onPress={() => setOptions(conversation)}
              style={styles.headerAction}
              accessibilityRole="button"
              accessibilityLabel="Chat options"
              testID="coach-chat-options"
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={C.text} />
            </PressableScale>
          ) : null
        }
      />

      <View style={styles.body}>{renderBody()}</View>

      {line ? (
        <Text
          variant="caption"
          style={[styles.allowance, { color: paused ? C.error : low ? C.warning : C.textMuted }]}
          accessibilityLiveRegion="polite"
          testID="coach-allowance"
        >
          {line}
        </Text>
      ) : null}

      <View style={[styles.composer, { paddingBottom: SPACING.sm + insets.bottom, borderTopColor: C.border, backgroundColor: C.surface }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={paused ? 'The coach is paused for now' : 'Ask your coach…'}
          placeholderTextColor={C.textMuted}
          editable={!paused}
          multiline
          maxLength={COACH_MESSAGE_MAX_LENGTH}
          style={[styles.input, { color: C.text, backgroundColor: C.background, borderColor: C.border }]}
          accessibilityLabel="Message to your coach"
          testID="coach-message-input"
        />
        <PressableScale
          onPress={() => submit(input)}
          disabled={!canSend}
          style={[styles.sendBtn, { backgroundColor: theme.primary }, !canSend && styles.sendDisabled]}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend, busy: sending }}
          testID="coach-send-button"
        >
          <Ionicons name="arrow-up" size={20} color={theme.onPrimary} />
        </PressableScale>
      </View>

      <CoachConversationSheet
        conversation={options}
        onClose={() => setOptions(null)}
        onRename={handleRename}
        renaming={rename.isPending}
        onDelete={handleDelete}
      />
    </KeyboardAvoidingView>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    body: { flex: 1 },
    list: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, gap: SPACING.md },
    headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    intro: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      gap: SPACING.sm,
    },
    introIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
    introText: { color: C.textMuted, textAlign: 'center' },
    suggestions: { alignSelf: 'stretch', gap: SPACING.sm, marginTop: SPACING.md },
    suggestion: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, paddingVertical: 14 },
    allowance: { textAlign: 'center', paddingHorizontal: SPACING.md, paddingBottom: SPACING.xs },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      borderTopWidth: 1,
    },
    input: {
      flex: 1,
      maxHeight: 120,
      minHeight: 44,
      borderWidth: 1,
      borderRadius: RADIUS.control,
      paddingHorizontal: SPACING.md,
      paddingTop: 11,
      paddingBottom: 11,
      fontSize: 15,
      ...FONT.regular,
    },
    sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    sendDisabled: { opacity: 0.4 },
  });
}
