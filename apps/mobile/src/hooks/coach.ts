import { useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { coachService } from '../services/coach.service';
import { useIdempotencyKey } from '../lib/idempotency';
import { useMyMember } from './members';
import { nutritionKeys, useAiUsage } from './nutrition';
import { AiCoachErrorCode, AiFeatureKey } from '../constants/enums';
import type { CoachConversation, CoachConversationPage, CoachMessage, CoachPage, SendCoachMessageResult } from '../types';

const CONVERSATIONS_PAGE = 20;
const MESSAGES_PAGE = 30;

export const coachKeys = {
  all: ['coach'] as const,
  list: (gymId: string | undefined, memberId: string | undefined) => [...coachKeys.all, 'list', gymId, memberId] as const,
  conversation: (gymId: string | undefined, memberId: string | undefined, id: string) =>
    [...coachKeys.all, 'conversation', gymId, memberId, id] as const,
};

function useIds() {
  const { user } = useAuth();
  const { data: member } = useMyMember();
  return { gymId: user?.gymId, memberId: member?.id };
}

/** The member's chats with the coach, most recent first, in pages. */
export function useCoachConversations() {
  const { gymId, memberId } = useIds();
  const query = useInfiniteQuery<CoachPage<CoachConversation>>({
    queryKey: coachKeys.list(gymId, memberId),
    queryFn: ({ pageParam }) =>
      coachService.listConversations(gymId!, memberId!, CONVERSATIONS_PAGE, (pageParam as string | null) ?? undefined),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(gymId && memberId),
  });
  const conversations = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  return { query, conversations };
}

/**
 * One chat's messages, oldest first. Pages load newest first, so `fetchNextPage` loads older messages.
 * Disabled for a chat that doesn't exist yet (`null`).
 */
export function useCoachMessages(conversationId: string | null) {
  const { gymId, memberId } = useIds();
  const query = useInfiniteQuery<CoachConversationPage>({
    queryKey: coachKeys.conversation(gymId, memberId, conversationId ?? ''),
    queryFn: ({ pageParam }) =>
      coachService.getConversation(gymId!, memberId!, conversationId!, MESSAGES_PAGE, (pageParam as string | null) ?? undefined),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(gymId && memberId && conversationId),
    // A deleted or expired chat won't come back, so its 404 shows straight away.
    retry: (failures, err) => (err as { code?: string }).code !== AiCoachErrorCode.COACH_CONVERSATION_NOT_FOUND && failures < 2,
  });
  const messages = useMemo<CoachMessage[]>(
    () => (query.data ? [...query.data.pages].reverse().flatMap((p) => p.items) : []),
    [query.data],
  );
  return { query, messages, conversation: query.data?.pages[0]?.conversation ?? null };
}

/** This month's coach messages left, and when they reset. Undefined until usage has loaded. */
export function useCoachAllowance() {
  const usageQ = useAiUsage();
  const feature = usageQ.data?.features.find((f) => f.feature === AiFeatureKey.COACH_CHAT);
  return {
    remaining: feature?.remaining,
    limit: feature?.limit,
    resetsAt: usageQ.data?.resetsAt,
    refetch: usageQ.refetch,
    dataUpdatedAt: usageQ.dataUpdatedAt,
  };
}

/** Sends a message (a new chat when `conversationId` is left out). Adds the exchange to the cached chat. */
export function useSendCoachMessage() {
  const { gymId, memberId } = useIds();
  const queryClient = useQueryClient();
  // A retried send isn't answered (and charged) twice.
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: { message: string; conversationId?: string }): Promise<SendCoachMessageResult> =>
      coachService.send(gymId!, memberId!, body, idem.keyFor(body)),
    onSuccess: (result) => {
      idem.done();
      queryClient.setQueryData<InfiniteData<CoachConversationPage>>(
        coachKeys.conversation(gymId, memberId, result.conversation.id),
        (data) => {
          if (!data || data.pages.length === 0) {
            return {
              pages: [{ conversation: result.conversation, items: result.messages, nextCursor: null }],
              pageParams: [null],
            };
          }
          const [newest, ...older] = data.pages;
          return {
            ...data,
            pages: [{ ...newest, conversation: result.conversation, items: [...newest.items, ...result.messages] }, ...older],
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: coachKeys.list(gymId, memberId) });
    },
    // Counted or released on the server either way, so the allowance is read again.
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...nutritionKeys.all, 'ai-usage'] }),
  });
}

export function useRenameCoachConversation() {
  const { gymId, memberId } = useIds();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => coachService.rename(gymId!, memberId!, id, title),
    onSuccess: (conversation) => {
      queryClient.invalidateQueries({ queryKey: coachKeys.list(gymId, memberId) });
      queryClient.setQueryData<InfiniteData<CoachConversationPage>>(
        coachKeys.conversation(gymId, memberId, conversation.id),
        (data) => (data ? { ...data, pages: data.pages.map((p) => ({ ...p, conversation })) } : data),
      );
    },
  });
}

export function useDeleteCoachConversation() {
  const { gymId, memberId } = useIds();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => coachService.remove(gymId!, memberId!, id),
    onSuccess: (_void, id) => {
      queryClient.removeQueries({ queryKey: coachKeys.conversation(gymId, memberId, id) });
    },
    // A 404 means it's already gone, so the list is refreshed either way.
    onSettled: () => queryClient.invalidateQueries({ queryKey: coachKeys.list(gymId, memberId) }),
  });
}
