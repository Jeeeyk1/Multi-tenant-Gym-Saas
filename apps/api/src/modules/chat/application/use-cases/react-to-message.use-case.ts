import { Injectable } from '@nestjs/common';
import { ChatRepository } from '../../infrastructure/persistence/chat.repository';
import { NotFoundError } from '../../../../common/errors/not-found.error';
import { assertNotArchived, openConversation } from '../conversation-access';
import { ForbiddenError } from '../../../../common/errors/forbidden.error';
import type { GymAuthUser } from '../../../../common/types/auth.types';

@Injectable()
export class ReactToMessageUseCase {
  constructor(private readonly repo: ChatRepository) {}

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

    await this.repo.addReaction(messageId, caller.sub, emoji);
    return { action: 'added' as const, emoji };
  }
}
