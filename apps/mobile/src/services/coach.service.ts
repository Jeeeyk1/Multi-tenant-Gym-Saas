import { api } from './api';
import type { CoachConversation, CoachConversationPage, CoachPage, SendCoachMessageResult } from '../types';

const base = (gymId: string, memberId: string) => `/gyms/${gymId}/members/${memberId}/ai/coach`;

function pageQuery(limit: number, before?: string): string {
  return `?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
}

/** The member's AI coach chat. Self only: the API refuses staff tokens. */
export const coachService = {
  listConversations: (gymId: string, memberId: string, limit: number, before?: string) =>
    api.get<CoachPage<CoachConversation>>(`${base(gymId, memberId)}/conversations${pageQuery(limit, before)}`),

  getConversation: (gymId: string, memberId: string, conversationId: string, limit: number, before?: string) =>
    api.get<CoachConversationPage>(`${base(gymId, memberId)}/conversations/${conversationId}${pageQuery(limit, before)}`),

  /** Without `conversationId` a new chat starts. */
  send: (gymId: string, memberId: string, body: { message: string; conversationId?: string }, idempotencyKey?: string) =>
    api.post<SendCoachMessageResult>(`${base(gymId, memberId)}/messages`, body, { idempotencyKey }),

  rename: (gymId: string, memberId: string, conversationId: string, title: string) =>
    api.patch<CoachConversation>(`${base(gymId, memberId)}/conversations/${conversationId}`, { title }),

  remove: (gymId: string, memberId: string, conversationId: string) =>
    api.delete<void>(`${base(gymId, memberId)}/conversations/${conversationId}`),
};
