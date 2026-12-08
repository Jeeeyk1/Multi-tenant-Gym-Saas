import { Injectable } from '@nestjs/common';
import { ChatRepository } from '../../infrastructure/persistence/chat.repository';
import { openConversation } from '../conversation-access';
import { ForbiddenError } from '../../../../common/errors/forbidden.error';
import type { GymAuthUser } from '../../../../common/types/auth.types';

@Injectable()
export class MarkConversationReadUseCase {
  constructor(private readonly repo: ChatRepository) {}

  async execute(gymId: string, conversationId: string, caller: GymAuthUser) {
    if (caller.gymId !== gymId) {
      throw new ForbiddenError('Gym access denied', 'GYM_ACCESS_DENIED');
    }

    await openConversation(this.repo, gymId, conversationId, caller);

    const result = await this.repo.markRead(conversationId, caller.sub);
    return { lastReadAt: result.lastReadAt };
  }
}
