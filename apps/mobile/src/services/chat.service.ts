import { api } from './api';
import type { BlockedUser, ChatMessage, CommunityRules, Conversation } from '../types';
import type { ReportReason } from '../constants/enums';

export const chatService = {
  getDefaultConversation: (gymId: string) =>
    api.get<Conversation>(`/gyms/${gymId}/conversations/default`),

  getMessages: (gymId: string, conversationId: string, limit = 50, before?: string) => {
    const query = before
      ? `?limit=${limit}&before=${encodeURIComponent(before)}`
      : `?limit=${limit}`;
    return api.get<ChatMessage[]>(`/gyms/${gymId}/conversations/${conversationId}/messages${query}`);
  },

  deleteMessage: (gymId: string, conversationId: string, msgId: string) =>
    api.delete<void>(`/gyms/${gymId}/conversations/${conversationId}/messages/${msgId}`),

  // ── Safety: report, block, community rules ────────────────────────────────

  reportMessage: (gymId: string, messageId: string, reason: ReportReason) =>
    api.post<{ ok: true }>(`/gyms/${gymId}/chat/messages/${messageId}/report`, { reason }),

  /** The API leaves blocked people's messages out of history and live delivery. */
  listBlocks: (gymId: string) => api.get<BlockedUser[]>(`/gyms/${gymId}/chat/blocks`),

  block: (gymId: string, userId: string) => api.post<{ ok: true }>(`/gyms/${gymId}/chat/blocks`, { userId }),

  unblock: (gymId: string, userId: string) => api.delete<void>(`/gyms/${gymId}/chat/blocks/${userId}`),

  getRules: (gymId: string) => api.get<CommunityRules>(`/gyms/${gymId}/chat/rules`),

  acceptRules: (gymId: string, version: number) =>
    api.post<CommunityRules>(`/gyms/${gymId}/chat/rules/accept`, { version }),
};
