import { WorkoutSuggestionUseCase } from './workout-suggestion.use-case';
import type { AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import type { AiRepository, MemberContext } from '../../infrastructure/persistence/ai.repository';
import type { MemberAiLimitsService } from '../member-ai-limits.service';

const mockLimits = { run: jest.fn() } as unknown as jest.Mocked<MemberAiLimitsService>;
const mockProvider = { chat: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
const mockRepo = {
  findMemberContext: jest.fn(),
  listExercisesGrouped: jest.fn(),
  saveWorkoutPlan: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;

const ctx: MemberContext = {
  memberId: 'member-1',
  userId: 'user-1',
  memberStatus: 'ACTIVE',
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
  daysPerWeek: 3,
  experienceLevel: 'BEGINNER',
  preferredStyle: null,
  dietType: 'NONE',
  injuries: 'Left knee',
  allergies: [],
  allergyNote: null,
  recentCheckInsCount: 4,
};

const run = () => new WorkoutSuggestionUseCase(mockProvider, mockRepo, mockLimits).execute('member-1', 'gym-1');
const sentPrompt = () => mockProvider.chat.mock.calls[0][0] as string;

describe('WorkoutSuggestionUseCase and health data consent', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.listExercisesGrouped.mockResolvedValue({});
    mockLimits.run.mockImplementation((_ctx, _feature, call) => call());
    mockProvider.chat.mockResolvedValue({ text: '{"weekPlan":[]}', tokensUsed: 100 } as never);
  });

  it('sends age, body measurements and injuries with consent', async () => {
    mockRepo.findMemberContext.mockResolvedValue(ctx);
    const result = await run();
    expect(sentPrompt()).toContain('- Age: 28');
    expect(sentPrompt()).toContain('- Target weight: 65 kg');
    expect(sentPrompt()).toContain('Injuries / limitations: Left knee');
    expect(result.healthDataUsed).toBe(true);
  });

  it('still builds a plan without consent, without any health detail', async () => {
    // The repository nulls the health fields without consent.
    mockRepo.findMemberContext.mockResolvedValue({
      ...ctx,
      healthDataConsent: false,
      age: null,
      weightKg: null,
      targetWeightKg: null,
      heightCm: null,
      injuries: null,
    });
    const result = await run();
    const prompt = sentPrompt();
    expect(prompt).not.toMatch(/Age: |Weight: |Height: |Injuries|avoid strain/);
    expect(prompt).toContain('not shared by the member');
    expect(prompt).toContain('Fitness goal: BUILD MUSCLE');
    expect(result.healthDataUsed).toBe(false);
    expect(mockRepo.saveWorkoutPlan).toHaveBeenCalled();
  });
});
