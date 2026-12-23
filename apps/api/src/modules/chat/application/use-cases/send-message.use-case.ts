import { Injectable } from '@nestjs/common';
import { ChatRepository } from '../../infrastructure/persistence/chat.repository';
import { ChatSafetyRepository } from '../../infrastructure/persistence/chat-safety.repository';
import { COMMUNITY_RULES_VERSION } from '../../domain/community-rules';
import { CommunityRulesPolicy } from '../community-rules.policy';
import { ChatRateLimits } from '../chat-rate-limits';
import { NotFoundError } from '../../../../common/errors/not-found.error';
import { assertNotArchived, openConversation } from '../conversation-access';
import { ForbiddenError } from '../../../../common/errors/forbidden.error';
import type { GymAuthUser } from '../../../../common/types/auth.types';
import { ConversationType, MEMBER_ROLE, MemberStatus } from '../../../../common/enums';

/** A member token with no staff role. */
const isMemberOnly = (caller: GymAuthUser) => caller.roles.length > 0 && caller.roles.every((role) => role === MEMBER_ROLE);

@Injectable()
export class SendMessageUseCase {
  constructor(
    private readonly repo: ChatRepository,
    private readonly safety: ChatSafetyRepository,
    private readonly rulesPolicy: CommunityRulesPolicy,
    private readonly limits: ChatRateLimits,
  ) {}

  async execute(
    gymId: string,
    conversationId: string,
    input: { content: string; replyToId?: string },
    caller: GymAuthUser,
  ) {
    if (caller.gymId !== gymId) {
      throw new ForbiddenError('Gym access denied', 'GYM_ACCESS_DENIED');
    }
    await this.limits.assertCanSend(caller.sub);

    // General is open to everyone in the gym; other channels need membership (moderators get in automatically).
    const { conversation } = await openConversation(this.repo, gymId, conversationId, caller);
    assertNotArchived(conversation);

    // If the caller has a gym_members record, their membership must be ACTIVE (and not past its expiry date) to chat.
    // Staff have no gym_members record so this check is skipped for them. A token that says
    // "member" with no record left (the account was deleted) is refused, not treated as staff.
    const gymMember = await this.repo.findGymMemberStatus(gymId, caller.sub);
    if (gymMember ? gymMember.status !== MemberStatus.ACTIVE : isMemberOnly(caller)) {
      throw new ForbiddenError('Membership is not active', 'MEMBERSHIP_NOT_ACTIVE');
    }

    // Members accept the community rules before their first post (App Store guideline 1.2).
    if (conversation.type === ConversationType.COMMUNITY && isMemberOnly(caller) && this.rulesPolicy.isEnforced()) {
      const accepted = await this.safety.rulesVersion(caller.sub);
      if (accepted !== COMMUNITY_RULES_VERSION) {
        throw new ForbiddenError('Please accept the community rules first', 'COMMUNITY_RULES_NOT_ACCEPTED');
      }
    }

    // A reply may only point at a message in this conversation — the stored
    // reference is echoed back with the parent's content and author.
    if (input.replyToId) {
      const parent = await this.repo.findMessageById(input.replyToId, conversationId);
      if (!parent) {
        throw new NotFoundError('Replied-to message not found', 'REPLY_TARGET_NOT_FOUND');
      }
    }

    return this.repo.createMessage({
      conversationId,
      senderId: caller.sub,
      type: 'TEXT',
      content: input.content,
      replyToId: input.replyToId,
    });
  }
}
