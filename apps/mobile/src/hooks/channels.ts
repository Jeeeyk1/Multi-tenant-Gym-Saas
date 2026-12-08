import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { chatService } from '../services/chat.service';
import type { ChannelView } from '../types';

export const channelKeys = {
  all: ['channels'] as const,
  list: (gymId: string | undefined) => [...channelKeys.all, 'list', gymId] as const,
};

/** Every channel the caller can see: General first, then by name. Archived channels are left out. */
export function useChannels() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<ChannelView[]>({
    queryKey: channelKeys.list(gymId),
    queryFn: () => chatService.listChannels(gymId!),
    enabled: Boolean(gymId),
  });
}

/** Refreshes membership, requests and unread counts after anything that changes them. */
export function useInvalidateChannels() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.invalidateQueries({ queryKey: channelKeys.list(gymId) }), [queryClient, gymId]);
}

export function useJoinChannel() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const invalidate = useInvalidateChannels();
  return useMutation({
    mutationFn: (channelId: string) => chatService.joinChannel(gymId!, channelId),
    onSuccess: () => invalidate(),
  });
}

export function useCancelJoinRequest() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const invalidate = useInvalidateChannels();
  return useMutation({
    mutationFn: (channelId: string) => chatService.cancelJoinRequest(gymId!, channelId),
    // Also when it fails: a 404 means staff already decided, so the list is out of date.
    onSettled: () => invalidate(),
  });
}

export function useLeaveChannel() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const invalidate = useInvalidateChannels();
  return useMutation({
    mutationFn: (channelId: string) => chatService.leaveChannel(gymId!, channelId),
    onSuccess: () => invalidate(),
  });
}
