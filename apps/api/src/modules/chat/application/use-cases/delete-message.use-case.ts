import { Injectable } from '@nestjs/common';
import { ChatRepository } from '../../infrastructure/persistence/chat.repository';
import { NotFoundError } from '../../../../common/errors/not-found.error';
import { isVisibleTo } from '../conversation-access';
import { ForbiddenError } from '../../../../common/errors/forbidden.error';
import type { GymAuthUser } from '../../../../common/types/auth.types';
import { hasPermission } from '../../../../common/auth/authorization';
import { Permission } from '../../../../common/enums';
import { ChatSessionsService } from '../chat-sessions.service';

@Injectable()
export class DeleteMessageUseCase {
  constructor(
    private readonly repo: ChatRepository,
    private readonly sessions: ChatSessionsService,
  ) {}

  async execute(
    gymId: string,
    conversationId: string,
    messageId: string,
    caller: GymAuthUser,
  ) {
    if (caller.gymId !== gymId) {
      throw new ForbiddenError('Gym access denied', 'GYM_ACCESS_DENIED');
    }

    // The conversation id comes from the URL — confirm it is one of this gym's.
    // An archived channel is hidden from members; moderators can still remove messages in it.
    const conversation = await this.repo.findConversation(conversationId, gymId);
    if (!conversation || !isVisibleTo(conversation, caller)) {
      throw new NotFoundError('Conversation not found', 'CONVERSATION_NOT_FOUND');
    }

    const message = await this.repo.findMessageById(messageId, conversationId);
    if (!message || message.isDeleted) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    const isSender = message.senderId === caller.sub;
    const canModerate = hasPermission(caller, Permission.CHAT_MANAGE);
    if (!isSender && !canModerate) {
      throw new ForbiddenError('Cannot delete this message', 'MESSAGE_CANNOT_DELETE');
    }

    const deleted = await this.repo.softDeleteMessage(messageId);
    // Announced here so a delete over REST (staff app, web) reaches open chats like one over the socket.
    this.sessions.announceMessageDeleted(conversationId, messageId);
    return deleted;
  }
}
