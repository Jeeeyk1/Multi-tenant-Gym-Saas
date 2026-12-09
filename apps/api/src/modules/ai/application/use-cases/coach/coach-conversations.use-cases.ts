import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../../../common/errors';
import { AiCoachRepository } from '../../../infrastructure/persistence/ai-coach.repository';
import { COACH_LIMITS, cleanTitle } from '../../../domain/coach-chat';
import {
  decodeCursor,
  encodeCursor,
  toConversationView,
  toMessageView,
  type CoachConversationView,
  type CoachMessageView,
  type Page,
} from '../../coach-views';

const notFound = () => new NotFoundError('Chat not found', 'COACH_CONVERSATION_NOT_FOUND');
const pageSize = (limit?: number) => Math.min(limit ?? COACH_LIMITS.pageSizeDefault, COACH_LIMITS.pageSizeMax);

/** The member's chats, most recent first. */
@Injectable()
export class ListCoachConversationsUseCase {
  constructor(private readonly repo: AiCoachRepository) {}

  async execute(memberId: string, gymId: string, opts: { limit?: number; before?: string }): Promise<Page<CoachConversationView>> {
    const limit = pageSize(opts.limit);
    const rows = await this.repo.listConversations(memberId, gymId, limit + 1, decodeCursor(opts.before));
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    return {
      items: items.map(toConversationView),
      nextCursor: rows.length > limit && last ? encodeCursor(last.lastMessageAt, last.id) : null,
    };
  }
}

/** One chat and a page of its messages. Items are oldest first; `nextCursor` loads older ones. */
@Injectable()
export class GetCoachConversationUseCase {
  constructor(private readonly repo: AiCoachRepository) {}

  async execute(
    memberId: string,
    gymId: string,
    conversationId: string,
    opts: { limit?: number; before?: string },
  ): Promise<{ conversation: CoachConversationView } & Page<CoachMessageView>> {
    const conversation = await this.repo.findConversation(conversationId, memberId, gymId);
    if (!conversation) throw notFound();
    const limit = pageSize(opts.limit);
    const rows = await this.repo.listMessages(conversation.id, limit + 1, decodeCursor(opts.before));
    const page = rows.slice(0, limit);
    const oldest = page[page.length - 1];
    return {
      conversation: toConversationView(conversation),
      items: page.reverse().map(toMessageView),
      nextCursor: rows.length > limit && oldest ? encodeCursor(oldest.createdAt, oldest.id) : null,
    };
  }
}

@Injectable()
export class RenameCoachConversationUseCase {
  constructor(private readonly repo: AiCoachRepository) {}

  async execute(memberId: string, gymId: string, conversationId: string, title: string): Promise<CoachConversationView> {
    const clean = cleanTitle(title);
    if (!clean) throw new ValidationError('Give the chat a name', 'COACH_TITLE_REQUIRED');
    const row = await this.repo.renameConversation(conversationId, memberId, gymId, clean);
    if (!row) throw notFound();
    return toConversationView(row);
  }
}

@Injectable()
export class DeleteCoachConversationUseCase {
  private readonly logger = new Logger(DeleteCoachConversationUseCase.name);

  constructor(private readonly repo: AiCoachRepository) {}

  async execute(memberId: string, gymId: string, conversationId: string): Promise<void> {
    const deleted = await this.repo.deleteConversation(conversationId, memberId, gymId);
    if (!deleted) throw notFound();
    this.logger.log(`coach conversation deleted gym=${gymId} member=${memberId} conversation=${conversationId}`);
  }
}
