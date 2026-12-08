import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../../components/Text';
import { Button, EmptyState, PressableScale, ScreenHeader, Skeleton, useToast } from '../../../components/ui';
import { CoachConversationSheet } from '../../../components/coach/CoachConversationSheet';
import { confirmDeleteChat } from '../../../components/coach/confirm-delete-chat';
import { COACH_LOW_ALLOWANCE, allowanceLine, chatDayLabel } from '../../../components/coach/coach-copy';
import { useTheme } from '../../../context/ThemeContext';
import {
  useCoachAllowance,
  useCoachConversations,
  useDeleteCoachConversation,
  useRenameCoachConversation,
} from '../../../hooks/coach';
import { formatApiError } from '../../../lib/format-error';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../../constants/theme';
import type { CoachConversation } from '../../../types';

const SKELETON_ROWS = 4;

/** The member's saved chats with the AI coach: open one, start a new one, rename or delete. */
export default function CoachChatsScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const { query: listQ, conversations } = useCoachConversations();
  const allowance = useCoachAllowance();
  const rename = useRenameCoachConversation();
  const remove = useDeleteCoachConversation();
  const [options, setOptions] = useState<CoachConversation | null>(null);

  // Chats change in the chat screen; the list catches up when it comes back into view.
  useFocusEffect(
    React.useCallback(() => {
      void listQ.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const openChat = (id: string) => router.push({ pathname: '/(member)/coach/[id]', params: { id } });
  const line = allowanceLine(allowance.remaining, allowance.resetsAt);
  const low = allowance.remaining !== undefined && allowance.remaining <= COACH_LOW_ALLOWANCE;

  const handleRename = (conversation: CoachConversation, title: string) => {
    rename.mutate(
      { id: conversation.id, title },
      {
        onSuccess: () => {
          setOptions(null);
          toast.show('Chat renamed');
        },
        onError: (err) => toast.show(formatApiError(err, 'Could not rename the chat. Try again.'), { tone: 'error' }),
      },
    );
  };

  const handleDelete = (conversation: CoachConversation) =>
    confirmDeleteChat(conversation.title, () =>
      remove.mutate(conversation.id, {
        onSuccess: () => toast.show('Chat deleted'),
        onError: (err) => toast.show(formatApiError(err, 'Could not delete the chat. Try again.'), { tone: 'error' }),
      }),
    );

  const renderRow = ({ item }: { item: CoachConversation }) => (
    <PressableScale
      onPress={() => openChat(item.id)}
      onLongPress={() => setOptions(item)}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${chatDayLabel(item.lastMessageAt)}`}
      accessibilityHint="Opens the chat. Long press for rename and delete."
      testID={`coach-chat-row-${item.id}`}
    >
      <Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.primary} />
      <View style={styles.rowText}>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="caption" style={{ color: C.textMuted }}>
          {chatDayLabel(item.lastMessageAt)}
        </Text>
      </View>
      <PressableScale
        onPress={() => setOptions(item)}
        hitSlop={8}
        style={styles.more}
        accessibilityRole="button"
        accessibilityLabel={`Options for ${item.title}`}
        testID={`coach-chat-options-${item.id}`}
      >
        <Ionicons name="ellipsis-horizontal" size={20} color={C.textMuted} />
      </PressableScale>
    </PressableScale>
  );

  const renderBody = () => {
    if (listQ.isLoading) {
      return (
        <View style={styles.content}>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <Skeleton key={i} height={64} radius={RADIUS.xl} />
          ))}
        </View>
      );
    }
    if (listQ.isError) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load your chats"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => listQ.refetch() }}
        />
      );
    }
    if (conversations.length === 0) {
      return (
        <EmptyState
          icon="chatbubbles-outline"
          title="No chats yet"
          message="Ask your coach about training, food, recovery or your progress. Chats are kept for 90 days."
          action={{ label: 'New chat', onPress: () => openChat('new') }}
        />
      );
    }
    return (
      <FlatList
        data={conversations}
        keyExtractor={(c) => c.id}
        renderItem={renderRow}
        contentContainerStyle={styles.content}
        onEndReached={() => listQ.hasNextPage && !listQ.isFetchingNextPage && listQ.fetchNextPage()}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl refreshing={listQ.isRefetching && !listQ.isFetchingNextPage} onRefresh={() => listQ.refetch()} tintColor={theme.primary} />
        }
        ListFooterComponent={
          <Text variant="caption" style={styles.footnote}>
            Chats are deleted 90 days after their last message.
          </Text>
        }
        showsVerticalScrollIndicator={false}
      />
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Coach chats"
        onBack={() => router.back()}
        right={
          <PressableScale
            onPress={() => openChat('new')}
            style={styles.headerAction}
            accessibilityRole="button"
            accessibilityLabel="New chat"
            testID="coach-new-chat-button"
          >
            <Ionicons name="create-outline" size={24} color={theme.primary} />
          </PressableScale>
        }
      />
      {line ? (
        <Text
          variant="caption"
          style={[styles.allowance, { color: allowance.remaining === 0 ? C.error : low ? C.warning : C.textMuted }]}
          accessibilityLiveRegion="polite"
          testID="coach-allowance"
        >
          {line}
        </Text>
      ) : null}
      {renderBody()}
      {conversations.length > 0 ? (
        <View style={[styles.bottom, { paddingBottom: SPACING.sm + insets.bottom }]}>
          <Button label="New chat" icon="add" onPress={() => openChat('new')} testID="coach-new-chat-bottom" />
        </View>
      ) : null}
      <CoachConversationSheet
        conversation={options}
        onClose={() => setOptions(null)}
        onRename={handleRename}
        renaming={rename.isPending}
        onDelete={handleDelete}
      />
    </View>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xl, gap: SPACING.sm },
    allowance: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.sm },
    headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingLeft: SPACING.md,
      paddingVertical: SPACING.sm + 2,
    },
    rowText: { flex: 1, minWidth: 0, gap: 2 },
    title: { color: C.text, fontSize: 15, ...FONT.semibold },
    more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    footnote: { color: C.textMuted, textAlign: 'center', marginTop: SPACING.md },
    bottom: { paddingHorizontal: SPACING.md, paddingTop: SPACING.sm },
  });
}
