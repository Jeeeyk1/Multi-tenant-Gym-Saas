import { Inject, Injectable, Logger } from '@nestjs/common';
import { AI_PROVIDER_PORT, type AiChatTurn, type AiProviderPort } from '../../../../../common/adapters/ai/ai-provider.port';
import { AiResponseError, NotFoundError, TooManyRequestsError } from '../../../../../common/errors';
import { AiCoachRole, AiFeature } from '../../../../../common/enums';
import { RateLimiterService } from '../../../../../common/rate-limiter/rate-limiter.service';
import { AiRepository } from '../../../infrastructure/persistence/ai.repository';
import { AiCoachRepository } from '../../../infrastructure/persistence/ai-coach.repository';
import { MemberAiLimitsService } from '../../member-ai-limits.service';
import { COACH_LIMITS, buildCoachSystemPrompt, coachTitle, plainReply } from '../../../domain/coach-chat';
import { toConversationView, toMessageView, type CoachConversationView, type CoachMessageView } from '../../coach-views';

export interface SendCoachMessageResult {
  conversation: CoachConversationView;
  /** The member's message and the coach's reply, oldest first. */
  messages: CoachMessageView[];
}

const UNAVAILABLE_MESSAGE = "The coach couldn't answer just now. Please try again.";

/**
 * A member sends a message to the AI coach, in a new chat or one of their own. The reply is grounded in
 * the member's own data, loaded here for the caller (never from the request). Nothing is saved when the
 * provider fails, so a retry sends the same text again; a reply that comes back is saved with the message.
 */
@Injectable()
export class SendCoachMessageUseCase {
  private readonly logger = new Logger(SendCoachMessageUseCase.name);

  constructor(
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    private readonly aiRepository: AiRepository,
    private readonly coachRepository: AiCoachRepository,
    private readonly limits: MemberAiLimitsService,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  async execute(
    memberId: string,
    gymId: string,
    input: { message: string; conversationId?: string },
  ): Promise<SendCoachMessageResult> {
    const sentAt = new Date();
    const ctx = await this.aiRepository.findMemberContext(memberId, gymId);
    if (!ctx) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    // Before the burst limit, so an inactive member is always told why, not to slow down.
    this.limits.assertMemberActive(ctx, AiFeature.COACH_CHAT);

    const withinBurst = await this.rateLimiter.hit(
      `ai:coach:rate:${ctx.userId}`,
      COACH_LIMITS.burstLimit,
      COACH_LIMITS.burstWindowSeconds,
    );
    if (!withinBurst) {
      throw new TooManyRequestsError('You are sending messages quickly. Please wait a moment and try again.', 'RATE_LIMITED');
    }

    const conversation = input.conversationId
      ? await this.coachRepository.findConversation(input.conversationId, memberId, gymId)
      : null;
    if (input.conversationId && !conversation) {
      throw new NotFoundError('Chat not found', 'COACH_CONVERSATION_NOT_FOUND');
    }

    const [history, context] = await Promise.all([
      conversation ? this.coachRepository.listMessages(conversation.id, COACH_LIMITS.historyMessages) : Promise.resolve([]),
      this.coachRepository.loadContext(memberId, gymId, ctx.timezone, sentAt),
    ]);
    if (!context) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');

    const messages: AiChatTurn[] = [
      ...history.reverse().map((m): AiChatTurn => ({
        role: m.role === AiCoachRole.ASSISTANT ? 'assistant' : 'user',
        content: m.content,
      })),
      { role: 'user', content: input.message },
    ];

    const response = await this.limits.run(ctx, AiFeature.COACH_CHAT, async () => {
      try {
        return await this.aiProvider.converse({
          system: buildCoachSystemPrompt(context),
          messages,
          maxTokens: COACH_LIMITS.maxOutputTokens,
          timeoutMs: COACH_LIMITS.timeoutMs,
        });
      } catch (err) {
        // Provider down, timed out or refused: nothing billed (the reservation is released), the app offers a retry.
        this.logger.warn(
          `coach provider call failed gym=${gymId} member=${memberId} conversation=${conversation?.id ?? 'new'}: ${err instanceof Error ? err.message : String(err)}`,
        );
        throw new AiResponseError(UNAVAILABLE_MESSAGE, 'AI_COACH_UNAVAILABLE');
      }
    });

    const reply = plainReply(response.text).slice(0, COACH_LIMITS.replyMaxLength);
    if (!reply) {
      this.logger.warn(`coach reply empty gym=${gymId} member=${memberId} out=${response.outputTokens}`);
      throw new AiResponseError(UNAVAILABLE_MESSAGE, 'AI_BAD_RESPONSE');
    }

    const saved = await this.coachRepository.saveExchange({
      conversation: conversation ? { id: conversation.id } : { gymId, memberId, title: coachTitle(input.message) },
      memberId,
      gymId,
      user: { content: input.message, at: sentAt },
      assistant: { content: reply, at: new Date(Math.max(Date.now(), sentAt.getTime() + 1)) },
    });
    if (!saved) throw new NotFoundError('Chat not found', 'COACH_CONVERSATION_NOT_FOUND');

    this.logger.log(
      `coach message gym=${gymId} member=${memberId} conversation=${saved.conversation.id} new=${!conversation} history=${history.length} health=${context.health !== null}`,
    );
    return { conversation: toConversationView(saved.conversation), messages: saved.messages.map(toMessageView) };
  }
}
