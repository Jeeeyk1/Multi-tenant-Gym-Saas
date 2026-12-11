import { GetExerciseInstructionsUseCase } from './get-exercise-instructions.use-case';
import { AiFeature } from '../../../../common/enums';
import type { AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import type { AiRepository, MemberContext } from '../../infrastructure/persistence/ai.repository';
import type { MemberAiLimitsService } from '../member-ai-limits.service';

const provider = { chat: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
const repo = { findMemberContext: jest.fn() } as unknown as jest.Mocked<AiRepository>;
const limits = { run: jest.fn() } as unknown as jest.Mocked<MemberAiLimitsService>;

const ctx: MemberContext = {
  memberId: 'member-1',
  memberStatus: 'ACTIVE',
  userId: 'user-1',
  fullName: 'Maria Santos',
  gymId: 'gym-1',
  gymName: 'Iron Temple',
  organizationId: 'org-1',
  timezone: 'Asia/Manila',
  healthDataConsent: true,
  age: 28,
  weightKg: 60,
  targetWeightKg: 65,
  heightCm: 165,
  fitnessGoal: 'BUILD_MUSCLE',
  activityLevel: 'MODERATE',
  daysPerWeek: 4,
  experienceLevel: 'BEGINNER',
  preferredStyle: 'WEIGHTS',
  dietType: 'NONE',
  injuries: null,
  allergies: [],
  allergyNote: null,
  recentCheckInsCount: 8,
};

const answer = {
  targetMuscles: ['Glutes', 'Hamstrings'],
  steps: ['Hinge at the hips', 'Stand tall'],
  commonMistakes: ['Rounding the back'],
  easier: 'Kettlebell deadlift',
  harder: 'Deficit deadlift',
};

describe('GetExerciseInstructionsUseCase', () => {
  const useCase = new GetExerciseInstructionsUseCase(provider, repo, limits);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberContext.mockResolvedValue(ctx);
    limits.run.mockImplementation((_ctx, _feature, call) => call());
  });

  it("asks the AI about the exercise through the member's limits and returns the parsed answer", async () => {
    provider.chat.mockResolvedValue({ text: 'Here you go: ' + JSON.stringify(answer) } as never);

    await expect(useCase.execute('Romanian Deadlift', 'member-1', 'gym-1')).resolves.toEqual(answer);
    expect(repo.findMemberContext).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(limits.run).toHaveBeenCalledWith(ctx, AiFeature.EXERCISE_INSTRUCTIONS, expect.any(Function));
    expect(provider.chat.mock.calls[0][0]).toContain('"Romanian Deadlift"');
  });

  it('answers not found without calling the AI when the member is not in this gym', async () => {
    repo.findMemberContext.mockResolvedValue(null);

    await expect(useCase.execute('Squat', 'member-1', 'gym-2')).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(limits.run).not.toHaveBeenCalled();
    expect(provider.chat).not.toHaveBeenCalled();
  });

  it('turns an unreadable AI reply into a retryable 502', async () => {
    provider.chat.mockResolvedValue({ text: 'Sorry, I cannot help with that.' } as never);

    await expect(useCase.execute('Squat', 'member-1', 'gym-1')).rejects.toMatchObject({
      code: 'AI_BAD_RESPONSE',
      statusCode: 502,
    });
  });

  it('does not call the AI when the member is over their limit', async () => {
    limits.run.mockRejectedValue(Object.assign(new Error('limit'), { code: 'AI_LIMIT_REACHED' }));

    await expect(useCase.execute('Squat', 'member-1', 'gym-1')).rejects.toMatchObject({ code: 'AI_LIMIT_REACHED' });
    expect(provider.chat).not.toHaveBeenCalled();
  });
});
