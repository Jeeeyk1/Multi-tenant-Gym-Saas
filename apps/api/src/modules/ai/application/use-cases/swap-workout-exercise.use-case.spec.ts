import { SwapWorkoutExerciseUseCase } from './swap-workout-exercise.use-case';
import { AiFeature, WorkoutEmphasis } from '../../../../common/enums';
import type { AiProviderPort } from '../../../../common/adapters/ai/ai-provider.port';
import type { AiRepository, MemberContext } from '../../infrastructure/persistence/ai.repository';
import type { MemberAiLimitsService } from '../member-ai-limits.service';

const provider = { chat: jest.fn() } as unknown as jest.Mocked<AiProviderPort>;
const repo = {
  getLatestWorkoutPlan: jest.fn(),
  findMemberContext: jest.fn(),
  listExercisesGrouped: jest.fn(),
  saveWorkoutPlan: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;
const limits = { run: jest.fn() } as unknown as jest.Mocked<MemberAiLimitsService>;

const ctx = {
  memberId: 'member-1',
  userId: 'user-1',
  gymId: 'gym-1',
  gymName: 'Iron Temple',
  organizationId: 'org-1',
  timezone: 'Asia/Manila',
  fitnessGoal: 'LOSE_WEIGHT',
  experienceLevel: 'INTERMEDIATE',
  injuries: 'left knee',
} as MemberContext;

const plan = (meta?: { emphasis: WorkoutEmphasis }) => ({
  weekPlan: [
    {
      day: 'Monday',
      focus: 'Legs',
      totalDurationMin: 50,
      sections: [
        {
          title: 'Main',
          exercises: [
            { name: 'Barbell Squat', sets: 4, reps: '8', restSec: 90, tip: null },
            { name: 'Leg Press', sets: 3, reps: '12', restSec: 60, tip: null },
          ],
        },
      ],
    },
    {
      day: 'Wednesday',
      focus: 'Upper',
      totalDurationMin: 45,
      sections: [{ title: 'Main', exercises: [{ name: 'Bench Press', sets: 4, reps: '8', restSec: 90, tip: null }] }],
    },
  ],
  ...(meta ? { meta } : {}),
});

const input = { day: 'Monday', sectionTitle: 'Main', exerciseName: 'Barbell Squat' };

function sentPrompt(): string {
  return provider.chat.mock.calls[0][0] as string;
}

describe('SwapWorkoutExerciseUseCase', () => {
  const useCase = new SwapWorkoutExerciseUseCase(provider, repo, limits);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.getLatestWorkoutPlan.mockResolvedValue({ suggestion: JSON.stringify(plan()), generatedAt: new Date() });
    repo.findMemberContext.mockResolvedValue(ctx);
    repo.listExercisesGrouped.mockResolvedValue({ Legs: ['Goblet Squat', 'Leg Press'] } as never);
    limits.run.mockImplementation((_ctx, _feature, call) => call());
    provider.chat.mockResolvedValue({
      text: '{"name":" Goblet Squat ","sets":3,"reps":12,"restSec":45,"tip":"Chest up"}',
    } as never);
  });

  it('replaces only the chosen exercise and saves the plan for this member and gym', async () => {
    const result = await useCase.execute('member-1', 'gym-1', input);

    expect(result).toEqual({ exercise: { name: 'Goblet Squat', sets: 3, reps: '12', restSec: 45, tip: 'Chest up' } });
    expect(limits.run).toHaveBeenCalledWith(ctx, AiFeature.EXERCISE_SWAP, expect.any(Function));
    expect(repo.findMemberContext).toHaveBeenCalledWith('member-1', 'gym-1');

    const [memberId, gymId, saved] = repo.saveWorkoutPlan.mock.calls[0];
    expect([memberId, gymId]).toEqual(['member-1', 'gym-1']);
    const savedPlan = JSON.parse(saved);
    expect(savedPlan.weekPlan[0].sections[0].exercises.map((e: { name: string }) => e.name)).toEqual([
      'Goblet Squat',
      'Leg Press',
    ]);
    expect(savedPlan.weekPlan[1]).toEqual(plan().weekPlan[1]);
  });

  it('tells the AI to avoid every exercise already in the plan, and the injury', async () => {
    await useCase.execute('member-1', 'gym-1', input);

    expect(sentPrompt()).toContain('NOT be any of these already in the plan: Barbell Squat, Leg Press, Bench Press');
    expect(sentPrompt()).toContain('avoid strain on: left knee');
  });

  it("uses the plan's saved emphasis over the member's goal", async () => {
    repo.getLatestWorkoutPlan.mockResolvedValue({
      suggestion: JSON.stringify(plan({ emphasis: WorkoutEmphasis.STRENGTH })),
      generatedAt: new Date(),
    });

    await useCase.execute('member-1', 'gym-1', input);
    expect(sentPrompt()).toContain('Fit a strength goal');
  });

  it("falls back to the member's goal when the plan has no emphasis", async () => {
    await useCase.execute('member-1', 'gym-1', input);
    expect(sentPrompt()).toContain('Fit a burn fat goal');
  });

  it("passes the member's reason on to the AI", async () => {
    await useCase.execute('member-1', 'gym-1', { ...input, reason: '  no barbell here  ' });
    expect(sentPrompt()).toContain('The member\'s reason for swapping: "no barbell here"');
  });

  it('answers not found when the member has no plan', async () => {
    repo.getLatestWorkoutPlan.mockResolvedValue(null);

    await expect(useCase.execute('member-1', 'gym-1', input)).rejects.toMatchObject({ code: 'WORKOUT_PLAN_NOT_FOUND' });
    expect(provider.chat).not.toHaveBeenCalled();
  });

  it('refuses a stored plan that is not valid JSON', async () => {
    repo.getLatestWorkoutPlan.mockResolvedValue({ suggestion: '{broken', generatedAt: new Date() });

    await expect(useCase.execute('member-1', 'gym-1', input)).rejects.toMatchObject({ code: 'WORKOUT_PLAN_CORRUPT' });
  });

  it.each([
    ['day', { ...input, day: 'Sunday' }, 'WORKOUT_DAY_NOT_FOUND'],
    ['section', { ...input, sectionTitle: 'Warm-up' }, 'WORKOUT_SECTION_NOT_FOUND'],
    ['exercise', { ...input, exerciseName: 'Deadlift' }, 'WORKOUT_EXERCISE_NOT_FOUND'],
  ])('answers not found for a %s that is not in the plan, without spending AI allowance', async (_label, body, code) => {
    await expect(useCase.execute('member-1', 'gym-1', body)).rejects.toMatchObject({ code });
    expect(limits.run).not.toHaveBeenCalled();
    expect(repo.saveWorkoutPlan).not.toHaveBeenCalled();
  });

  it('answers not found when the member is not in this gym', async () => {
    repo.findMemberContext.mockResolvedValue(null);

    await expect(useCase.execute('member-1', 'gym-2', input)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(provider.chat).not.toHaveBeenCalled();
  });

  it('keeps the old plan when the AI reply has no exercise name', async () => {
    provider.chat.mockResolvedValue({ text: '{"name":"  ","sets":3}' } as never);

    await expect(useCase.execute('member-1', 'gym-1', input)).rejects.toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(repo.saveWorkoutPlan).not.toHaveBeenCalled();
  });
});
