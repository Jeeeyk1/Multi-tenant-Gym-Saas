import { GetNutritionCalendarUseCase } from './get-nutrition-calendar.use-case';
import type { FitnessPlanRepository } from '../../infrastructure/persistence/fitness-plan.repository';
import { NutritionDayStatus } from '../../../../common/enums';

const mockRepo = {
  findMember: jest.fn(),
  sumFoodLogsByDay: jest.fn(),
  listPlanTargetsForMonth: jest.fn(),
} as unknown as jest.Mocked<FitnessPlanRepository>;

describe('GetNutritionCalendarUseCase', () => {
  const useCase = new GetNutritionCalendarUseCase(mockRepo);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMember.mockResolvedValue({ timezone: 'Asia/Manila' } as never);
  });

  it('judges each day against the plan active that day, including a plan saved mid-month', async () => {
    mockRepo.sumFoodLogsByDay.mockResolvedValue([
      { date: '2026-12-03', entries: 3, estimatedEntries: 3, kcal: 2000, proteinG: 120 },
      { date: '2026-12-10', entries: 2, estimatedEntries: 2, kcal: 2000, proteinG: 120 },
    ]);
    mockRepo.listPlanTargetsForMonth.mockResolvedValue([
      { createdAt: new Date('2026-11-01T02:00:00Z'), targetKcal: 2000, proteinG: 120 },
      // Saved on Dec 10 in Manila (02:00 UTC = 10:00 local): applies from that day on.
      { createdAt: new Date('2026-12-10T02:00:00Z'), targetKcal: 2600, proteinG: 160 },
    ]);

    const { days } = await useCase.execute('gym-1', 'member-1', '2026-12');

    expect(mockRepo.sumFoodLogsByDay).toHaveBeenCalledWith('member-1', '2026-12', 'Asia/Manila');
    expect(days.map((d) => [d.date, d.targetKcal, d.status])).toEqual([
      ['2026-12-03', 2000, NutritionDayStatus.ON_TARGET],
      ['2026-12-10', 2600, NutritionDayStatus.OFF_TARGET],
    ]);
  });

  it('marks days before the first plan as having no target', async () => {
    mockRepo.sumFoodLogsByDay.mockResolvedValue([{ date: '2026-12-02', entries: 1, estimatedEntries: 1, kcal: 800, proteinG: 30 }]);
    mockRepo.listPlanTargetsForMonth.mockResolvedValue([]);

    const { days } = await useCase.execute('gym-1', 'member-1', '2026-12');

    expect(days[0]).toMatchObject({ targetKcal: null, targetProteinG: null, status: NutritionDayStatus.NO_TARGET });
  });

  it('returns 404 for a member not in the gym', async () => {
    mockRepo.findMember.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', 'member-9', '2026-12')).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });
});
