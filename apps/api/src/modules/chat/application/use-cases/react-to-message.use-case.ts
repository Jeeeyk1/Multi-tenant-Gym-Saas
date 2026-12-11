import { Injectable } from '@nestjs/common';
import { ChatRepository } from '../../infrastructure/persistence/chat.repository';
import { NotFoundError } from '../../../../common/errors/not-found.error';
import { assertNotArchived, openConversation } from '../conversation-access';
import { ForbiddenError } from '../../../../common/errors/forbidden.error';
import type { GymAuthUser } from '../../../../common/types/auth.types';
import { ConflictError, ValidationError } from '../../../../common/errors';
import { ChatLimitErrorCode } from '../../../../common/enums';
import { ChatRateLimits } from '../chat-rate-limits';
import { isSingleEmoji, MAX_REACTIONS_PER_USER_PER_MESSAGE } from '../../domain/reaction-rules';

@Injectable()
export class ReactToMessageUseCase {
  constructor(
    private readonly repo: ChatRepository,
    private readonly limits: ChatRateLimits,
  ) {}

  async execute(
    gymId: string,
    conversationId: string,
    messageId: string,
    emoji: string,
    caller: GymAuthUser,
  ) {
    if (caller.gymId !== gymId) {
      throw new ForbiddenError('Gym access denied', 'GYM_ACCESS_DENIED');
    }
    // Same rule as the DTO, here too so every caller of the use case gets it.
    if (!isSingleEmoji(emoji)) throw new ValidationError('emoji must be a single emoji', 'VALIDATION_FAILED');
    await this.limits.assertCanReact(caller.sub);

    const { conversation } = await openConversation(this.repo, gymId, conversationId, caller);
    assertNotArchived(conversation);

    const message = await this.repo.findMessageById(messageId, conversationId);
    if (!message || message.isDeleted) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    const existing = await this.repo.findReaction(messageId, caller.sub, emoji);
    if (existing) {
      await this.repo.removeReaction(messageId, caller.sub, emoji);
      return { action: 'removed' as const, emoji };
    }

    if ((await this.repo.countUserReactions(messageId, caller.sub)) >= MAX_REACTIONS_PER_USER_PER_MESSAGE) {
      throw new ConflictError(
        `You can add up to ${MAX_REACTIONS_PER_USER_PER_MESSAGE} reactions to a message.`,
        ChatLimitErrorCode.REACTION_LIMIT_REACHED,
      );
    }
    await this.repo.addReaction(messageId, caller.sub, emoji);
    return { action: 'added' as const, emoji };
  }
}
