import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { chatService } from '../services/chat.service';
import type { BlockedUser } from '../types';

export const chatSafetyKeys = {
  blocks: (gymId: string | undefined) => ['chat', 'blocks', gymId] as const,
};

/** People the signed-in user blocked in chat. */
export function useBlockedUsers() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<BlockedUser[]>({
    queryKey: chatSafetyKeys.blocks(gymId),
    queryFn: () => chatService.listBlocks(gymId!),
    enabled: Boolean(gymId),
  });
}

export function useUnblockUser() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => chatService.unblock(gymId!, userId),
    onSuccess: (_data, userId) => {
      queryClient.setQueryData<BlockedUser[]>(chatSafetyKeys.blocks(gymId), (prev) =>
        prev?.filter((b) => b.userId !== userId),
      );
    },
  });
}
