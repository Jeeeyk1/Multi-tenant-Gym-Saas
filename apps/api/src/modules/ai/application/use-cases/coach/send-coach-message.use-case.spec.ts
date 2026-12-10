import { Logger } from '@nestjs/common';
import { SendCoachMessageUseCase } from './send-coach-message.use-case';
import { MemberAiLimitsService } from '../../member-ai-limits.service';
import type { AiProviderPort } from '../../../../../common/adapters/ai/ai-provider.port';
import type { AiRepository } from '../../../infrastructure/persistence/ai.repository';
import type { AiCoachRepository } from '../../../infrastructure/persistence/ai-coach.repository';
import type { RateLimiterService } from '../../../../../common/rate-limiter/rate-limiter.service';
import type { AiAllowanceService } from '../../../../ai-usage/application/ai-allowance.service';
import type { CoachContext } from '../../../domain/coach-chat';
import { AiCoachRole, AiFeature } from '../../../../../common/enums';
import { MONTHLY_MEMBER_AI_LIMITS } from '../../../domain/member-ai-limits';

const provider = { chat: jest.fn(), converse: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
const aiRepo = {
  findMemberContext: jest.fn(),
  monthBounds: jest.fn(),
  reserveMemberUsage: jest.fn(),
  completeUsage: jest.fn(),
  releaseUsage: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;
const coachRepo = {
  listConversations: jest.fn(),
  findConversation: jest.fn(),
  listMessages: jest.fn(),
  saveExchange: jest.fn(),
  renameConversation: jest.fn(),
  deleteConversation: jest.fn(),
  loadContext: jest.fn(),
} as unknown as jest.Mocked<AiCoachRepository>;
const rateLimiter = { hit: jest.fn() } as unknown as jest.Mocked<RateLimiterService>;
const allowance = { assertMemberPoolAvailable: jest.fn() } as unknown as jest.Mocked<AiAllowanceService>;

const member = { memberId: 'm-1', userId: 'u-1', gymId: 'gym-1', organizationId: 'org-1', timezone: 'Asia/Manila', memberStatus: 'ACTIVE' };
const context: CoachContext = {
  today: '2026-12-09',
  unitSystem: 'METRIC',
  fitnessGoal: 'BUILD_MUSCLE',
  experienceLevel: 'BEGINNER',
  activityLevel: null,
  preferredStyle: null,
  daysPerWeek: 3,
  dietType: 'VEGAN',
  allergies: [],
  allergyNote: null,
  health: null,
  eatenToday: { kcal: 900, proteinG: 40, meals: 2 },
  workouts: { sessionsLast30Days: 4, recent: [] },
  improvements: [],
};
const convo = { id: '11111111-1111-4111-8111-111111111111', title: 'Leg day', createdAt: new Date(), lastMessageAt: new Date() };
const reply = { text: ' Try 3 sets of squats. ', tokensUsed: 120, inputTokens: 100, outputTokens: 20, model: 'openai/gpt-oss-120b' };
const month = { start: new Date('2026-11-30T16:00:00Z'), end: new Date('2026-12-31T16:00:00Z') };

function useCase() {
  const limits = new MemberAiLimitsService(aiRepo, allowance);
  return new SendCoachMessageUseCase(provider, aiRepo, coachRepo, limits, rateLimiter);
}

describe('SendCoachMessageUseCase', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    aiRepo.findMemberContext.mockResolvedValue(member as never);
    aiRepo.monthBounds.mockResolvedValue(month);
    aiRepo.reserveMemberUsage.mockResolvedValue('usage-1');
    allowance.assertMemberPoolAvailable.mockResolvedValue(undefined);
    rateLimiter.hit.mockResolvedValue(true);
    coachRepo.loadContext.mockResolvedValue(context);
    coachRepo.listMessages.mockResolvedValue([]);
    provider.converse.mockResolvedValue(reply);
    coachRepo.saveExchange.mockImplementation(async (input) => ({
      conversation: convo,
      messages: [
        { id: 'msg-1', role: AiCoachRole.USER, content: input.user.content, createdAt: input.user.at },
        { id: 'msg-2', role: AiCoachRole.ASSISTANT, content: input.assistant.content, createdAt: input.assistant.at },
      ],
    }));
  });

  it('starts a chat: the title is the first message, the prompt has the rules and context, usage is counted', async () => {
    const result = await useCase().execute('m-1', 'gym-1', { message: 'How do I start squatting?' });

    expect(coachRepo.findConversation).not.toHaveBeenCalled();
    expect(coachRepo.loadContext).toHaveBeenCalledWith('m-1', 'gym-1', 'Asia/Manila', expect.any(Date));
    const request = provider.converse.mock.calls[0][0];
    expect(request.messages).toEqual([{ role: 'user', content: 'How do I start squatting?' }]);
    expect(request.maxTokens).toBe(600);
    expect(request.timeoutMs).toBe(30_000);
    expect(request.system).toContain('You are not a doctor');
    expect(request.system).toContain('Vegan');
    expect(request.system).toContain("hasn't agreed to share health data");
    expect(aiRepo.reserveMemberUsage).toHaveBeenCalledWith(member, AiFeature.COACH_CHAT, MONTHLY_MEMBER_AI_LIMITS[AiFeature.COACH_CHAT], month.start);
    expect(aiRepo.completeUsage).toHaveBeenCalledWith('usage-1', reply);

    const saved = coachRepo.saveExchange.mock.calls[0][0];
    expect(saved.conversation).toEqual({ gymId: 'gym-1', memberId: 'm-1', title: 'How do I start squatting?' });
    expect(saved.assistant.content).toBe('Try 3 sets of squats.');
    expect(saved.assistant.at.getTime()).toBeGreaterThan(saved.user.at.getTime());
    expect(result.conversation).toEqual(convo);
    expect(result.messages.map((m) => m.role)).toEqual([AiCoachRole.USER, AiCoachRole.ASSISTANT]);
  });

  it('continues a chat with its last 10 messages, oldest first', async () => {
    coachRepo.findConversation.mockResolvedValue(convo);
    coachRepo.listMessages.mockResolvedValue([
      { id: 'b', role: AiCoachRole.ASSISTANT, content: 'Squats.', createdAt: new Date(2) },
      { id: 'a', role: AiCoachRole.USER, content: 'Legs?', createdAt: new Date(1) },
    ]);

    await useCase().execute('m-1', 'gym-1', { message: 'How many sets?', conversationId: convo.id });

    expect(coachRepo.findConversation).toHaveBeenCalledWith(convo.id, 'm-1', 'gym-1');
    expect(coachRepo.listMessages).toHaveBeenCalledWith(convo.id, 10);
    expect(provider.converse.mock.calls[0][0].messages).toEqual([
      { role: 'user', content: 'Legs?' },
      { role: 'assistant', content: 'Squats.' },
      { role: 'user', content: 'How many sets?' },
    ]);
    expect(coachRepo.saveExchange.mock.calls[0][0].conversation).toEqual({ id: convo.id });
  });

  it("404s for a chat that isn't this member's, before any AI call", async () => {
    coachRepo.findConversation.mockResolvedValue(null);
    await expect(
      useCase().execute('m-1', 'gym-1', { message: 'hi', conversationId: convo.id }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'COACH_CONVERSATION_NOT_FOUND' });
    expect(provider.converse).not.toHaveBeenCalled();
  });

  it('404s when the member is not in this gym', async () => {
    aiRepo.findMemberContext.mockResolvedValue(null);
    await expect(useCase().execute('m-1', 'gym-2', { message: 'hi' })).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });

  it('applies the burst limit per member', async () => {
    rateLimiter.hit.mockResolvedValue(false);
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
    expect(rateLimiter.hit).toHaveBeenCalledWith('ai:coach:rate:u-1', 10, 60);
    expect(provider.converse).not.toHaveBeenCalled();
  });

  it('refuses when the monthly allowance is used up, with the reset date', async () => {
    aiRepo.reserveMemberUsage.mockResolvedValue(null);
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({
      statusCode: 429,
      code: 'MEMBER_AI_LIMIT_REACHED',
      details: { resetsAt: expect.any(String) },
    });
    expect(provider.converse).not.toHaveBeenCalled();
    expect(coachRepo.saveExchange).not.toHaveBeenCalled();
  });

  it('refuses an expired member with 403 MEMBERSHIP_NOT_ACTIVE: no provider call, nothing saved or counted', async () => {
    aiRepo.findMemberContext.mockResolvedValue({ ...member, memberStatus: 'EXPIRED' } as never);
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({
      statusCode: 403,
      code: 'MEMBERSHIP_NOT_ACTIVE',
    });
    expect(aiRepo.reserveMemberUsage).not.toHaveBeenCalled();
    expect(provider.converse).not.toHaveBeenCalled();
    expect(coachRepo.saveExchange).not.toHaveBeenCalled();
  });

  it('tells an expired member their membership is the reason even past the burst limit (BUG-0104)', async () => {
    aiRepo.findMemberContext.mockResolvedValue({ ...member, memberStatus: 'EXPIRED' } as never);
    rateLimiter.hit.mockResolvedValue(false);
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
    expect(rateLimiter.hit).not.toHaveBeenCalled();
  });

  it("refuses when the gym's member AI pool is used up", async () => {
    allowance.assertMemberPoolAvailable.mockRejectedValue(Object.assign(new Error('paused'), { code: 'GYM_AI_ALLOWANCE_EXCEEDED' }));
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({ code: 'GYM_AI_ALLOWANCE_EXCEEDED' });
    expect(provider.converse).not.toHaveBeenCalled();
  });

  it('turns a provider failure or timeout into a retryable error, releases the usage and saves nothing', async () => {
    provider.converse.mockRejectedValue(new Error('Request timed out.'));
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({
      statusCode: 502,
      code: 'AI_COACH_UNAVAILABLE',
    });
    expect(aiRepo.releaseUsage).toHaveBeenCalledWith('usage-1');
    expect(coachRepo.saveExchange).not.toHaveBeenCalled();
  });

  it('refuses an empty reply (still counted) and saves nothing', async () => {
    provider.converse.mockResolvedValue({ ...reply, text: '   ' });
    await expect(useCase().execute('m-1', 'gym-1', { message: 'hi' })).rejects.toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(aiRepo.completeUsage).toHaveBeenCalled();
    expect(coachRepo.saveExchange).not.toHaveBeenCalled();
  });

  it('404s when the chat was deleted while the coach was answering', async () => {
    coachRepo.findConversation.mockResolvedValue(convo);
    coachRepo.saveExchange.mockResolvedValue(null);
    await expect(
      useCase().execute('m-1', 'gym-1', { message: 'hi', conversationId: convo.id }),
    ).rejects.toMatchObject({ code: 'COACH_CONVERSATION_NOT_FOUND' });
  });
});
