import { api } from './api';
import type { BlockedUser, ChannelView, ChatMessage, CommunityRules, JoinChannelResult } from '../types';
import type { ReportReason } from '../constants/enums';

export const chatService = {
  // A channel is a community conversation: messages and read marking use its id as the conversation id.
  listChannels: (gymId: string) => api.get<ChannelView[]>(`/gyms/${gymId}/channels`),

  /** Open channels join straight away; channels that need approval create a pending request. */
  joinChannel: (gymId: string, channelId: string) =>
    api.post<JoinChannelResult>(`/gyms/${gymId}/channels/${channelId}/join`),

  cancelJoinRequest: (gymId: string, channelId: string) =>
    api.delete<void>(`/gyms/${gymId}/channels/${channelId}/join-request`),

  leaveChannel: (gymId: string, channelId: string) =>
    api.post<void>(`/gyms/${gymId}/channels/${channelId}/leave`),

  markRead: (gymId: string, conversationId: string) =>
    api.post<{ lastReadAt: string }>(`/gyms/${gymId}/conversations/${conversationId}/read`),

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
