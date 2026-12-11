import { GetMemberAiUsageUseCase } from './get-member-ai-usage.use-case';
import { AiFeature } from '../../../../common/enums';
import type { AiRepository, MemberContext } from '../../infrastructure/persistence/ai.repository';
import type { MemberAiLimitsService } from '../member-ai-limits.service';

const repo = { findMemberContext: jest.fn() } as unknown as jest.Mocked<AiRepository>;
const limits = { getUsage: jest.fn() } as unknown as jest.Mocked<MemberAiLimitsService>;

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

describe('GetMemberAiUsageUseCase', () => {
  const useCase = new GetMemberAiUsageUseCase(repo, limits);

  beforeEach(() => jest.clearAllMocks());

  it("reads usage for the member's context at this gym", async () => {
    const usage = { features: [{ feature: AiFeature.MEAL_SUGGESTION, used: 2, limit: 30, remaining: 28 }] };
    repo.findMemberContext.mockResolvedValue(ctx);
    limits.getUsage.mockResolvedValue(usage as never);

    await expect(useCase.execute('member-1', 'gym-1')).resolves.toBe(usage);
    expect(repo.findMemberContext).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(limits.getUsage).toHaveBeenCalledWith(ctx);
  });

  it('answers not found for a member who is not in this gym', async () => {
    repo.findMemberContext.mockResolvedValue(null);

    await expect(useCase.execute('member-1', 'gym-2')).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND', statusCode: 404 });
    expect(limits.getUsage).not.toHaveBeenCalled();
  });
});
