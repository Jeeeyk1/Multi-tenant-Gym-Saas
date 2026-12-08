import { ConflictError, ForbiddenError, NotFoundError } from '../../../common/errors';
import { hasPermission } from '../../../common/auth/authorization';
import { ConversationType, Permission } from '../../../common/enums';
import type { AuthenticatedUser, GymAuthUser } from '../../../common/types/auth.types';
import type { ChatRepository } from '../infrastructure/persistence/chat.repository';

// Who may read and post in a conversation. Shared by the REST use cases and the socket `join`, so a socket can't
// get into a channel the REST API would refuse.

export interface AccessibleConversation {
  id: string;
  type: string;
  isDefault: boolean;
  archivedAt?: Date | null;
}

type MembershipRepo = Pick<ChatRepository, 'findConversation' | 'findMembership' | 'upsertMembership'>;

/** Staff who moderate chat read every channel, archived ones included. */
export function canModerateChat(caller: AuthenticatedUser): boolean {
  return hasPermission(caller, Permission.CHAT_MANAGE);
}

/** Archived channels are hidden from everyone except moderators, who keep the history for moderation. */
export function isVisibleTo(conversation: AccessibleConversation, caller: AuthenticatedUser): boolean {
  return !conversation.archivedAt || canModerateChat(caller);
}

/**
 * The caller's membership row, or null when they aren't in the conversation.
 * - General (the default community conversation): everyone in the gym, enrolled the first time they use it.
 * - Other channels: people who joined, or whose request was approved. Moderators are enrolled when they open one.
 * - Direct and group conversations: membership only.
 */
export function resolveMembership(repo: MembershipRepo, conversation: AccessibleConversation, caller: GymAuthUser) {
  if (conversation.type === ConversationType.COMMUNITY && (conversation.isDefault || canModerateChat(caller))) {
    return repo.upsertMembership(conversation.id, caller.sub);
  }
  return repo.findMembership(conversation.id, caller.sub);
}

/**
 * Loads one of this gym's conversations for the caller and checks they're in it.
 * Throws CONVERSATION_NOT_FOUND (also for an archived channel a member can't see) or NOT_CONVERSATION_MEMBER.
 */
export async function openConversation(repo: MembershipRepo, gymId: string, conversationId: string, caller: GymAuthUser) {
  const conversation = await repo.findConversation(conversationId, gymId);
  if (!conversation || !isVisibleTo(conversation, caller)) {
    throw new NotFoundError('Conversation not found', 'CONVERSATION_NOT_FOUND');
  }
  const membership = await resolveMembership(repo, conversation, caller);
  if (!membership) {
    throw new ForbiddenError('Not a conversation member', 'NOT_CONVERSATION_MEMBER');
  }
  return { conversation, membership };
}

/** Nobody posts or reacts in an archived channel; its history stays as it was. */
export function assertNotArchived(conversation: AccessibleConversation): void {
  if (conversation.archivedAt) {
    throw new ConflictError('This channel is archived', 'CHANNEL_ARCHIVED');
  }
}
