import { LogFoodUseCase } from './log-food.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import type { BadgesService } from '../../../badges/badges.service';

const mockRepo = {
  findMemberGymTimezone: jest.fn(),
  createFoodLog: jest.fn(),
  middayOf: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;
const mockBadges = { checkAuto: jest.fn() } as unknown as jest.Mocked<BadgesService>;

const NOW = new Date('2026-12-01T03:00:00Z'); // 11:00 on Dec 1 in Manila

describe('LogFoodUseCase', () => {
  const useCase = new LogFoodUseCase(mockRepo, mockBadges);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
    mockRepo.findMemberGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.createFoodLog.mockResolvedValue({ id: 'log-1' } as never);
  });

  afterEach(() => jest.useRealTimers());

  it('logs a meal now when no date is given, or the date is today', async () => {
    await useCase.execute('member-1', 'gym-1', { description: 'Eggs', calories: 150 });
    await useCase.execute('member-1', 'gym-1', { description: 'Eggs', date: '2026-12-01' });

    expect(mockRepo.middayOf).not.toHaveBeenCalled();
    expect(mockBadges.checkAuto).toHaveBeenCalledWith('member-1', 'gym-1', ['NUTRITION_MONTHS']);
    expect(mockRepo.createFoodLog.mock.calls.map((c) => c[1].loggedAt)).toEqual([undefined, undefined]);
  });

  it('adds a meal to an earlier day at midday in the gym timezone', async () => {
    const midday = new Date('2026-11-20T04:00:00Z');
    mockRepo.middayOf.mockResolvedValue(midday);

    await useCase.execute('member-1', 'gym-1', { description: 'Adobo', calories: 600, date: '2026-11-20' });

    expect(mockRepo.middayOf).toHaveBeenCalledWith('2026-11-20', 'Asia/Manila');
    expect(mockRepo.createFoodLog).toHaveBeenCalledWith('member-1', expect.objectContaining({ loggedAt: midday }));
  });

  it.each(['2026-10-31', '2026-12-02'])('rejects %s (older than 30 days or in the future)', async (date) => {
    await expect(useCase.execute('member-1', 'gym-1', { description: 'Rice', date })).rejects.toMatchObject({
      code: 'FOOD_LOG_DATE_OUT_OF_RANGE',
    });
    expect(mockRepo.createFoodLog).not.toHaveBeenCalled();
  });
});
