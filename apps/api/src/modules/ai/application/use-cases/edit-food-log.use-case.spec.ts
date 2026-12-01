import { EditFoodLogUseCase } from './edit-food-log.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';
import type { BadgesService } from '../../../badges/badges.service';

const mockRepo = {
  findMemberGymTimezone: jest.fn(),
  findFoodLog: jest.fn(),
  updateFoodLog: jest.fn(),
  deleteFoodLog: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;
const mockBadges = { checkAuto: jest.fn() } as unknown as jest.Mocked<BadgesService>;

const NOW = new Date('2026-12-01T03:00:00Z');

describe('EditFoodLogUseCase', () => {
  const useCase = new EditFoodLogUseCase(mockRepo, mockBadges);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
    mockRepo.findMemberGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.updateFoodLog.mockResolvedValue({ id: 'log-1' } as never);
    mockRepo.deleteFoodLog.mockResolvedValue(true);
  });

  afterEach(() => jest.useRealTimers());

  it('edits a meal from within the last 30 days', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-11-15T04:00:00Z') } as never);

    await useCase.update('member-1', 'gym-1', 'log-1', { calories: 520 }, 'user-1');

    expect(mockRepo.findFoodLog).toHaveBeenCalledWith('log-1', 'member-1');
    expect(mockRepo.updateFoodLog).toHaveBeenCalledWith('log-1', 'member-1', { calories: 520 });
  });

  it('deletes a meal from within the last 30 days', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-12-01T00:30:00Z') } as never);

    await useCase.remove('member-1', 'gym-1', 'log-1', 'user-1');

    expect(mockRepo.deleteFoodLog).toHaveBeenCalledWith('log-1', 'member-1');
  });

  it("won't change a meal older than 30 days", async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-10-30T04:00:00Z') } as never);

    await expect(useCase.remove('member-1', 'gym-1', 'log-1', 'user-1')).rejects.toMatchObject({ code: 'FOOD_LOG_TOO_OLD' });
    expect(mockRepo.deleteFoodLog).not.toHaveBeenCalled();
  });

  it("returns 404 for another member's meal", async () => {
    mockRepo.findFoodLog.mockResolvedValue(null);

    await expect(useCase.update('member-1', 'gym-1', 'log-9', { calories: 1 }, 'user-1')).rejects.toMatchObject({
      code: 'FOOD_LOG_NOT_FOUND',
    });
    expect(mockRepo.updateFoodLog).not.toHaveBeenCalled();
  });

  it('uses the gym timezone to decide the day: 11:30 pm UTC on Oct 31 is Nov 1 in Manila, still editable', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-10-31T23:30:00Z') } as never);

    await useCase.update('member-1', 'gym-1', 'log-1', { description: 'Late snack' }, 'user-1');

    expect(mockRepo.updateFoodLog).toHaveBeenCalled();
  });

  it('returns 404, not an error, when the meal was deleted between the check and the write', async () => {
    mockRepo.findFoodLog.mockResolvedValue({ id: 'log-1', loggedAt: new Date('2026-11-30T04:00:00Z') } as never);
    mockRepo.deleteFoodLog.mockResolvedValue(false);
    mockRepo.updateFoodLog.mockResolvedValue(null);

    await expect(useCase.remove('member-1', 'gym-1', 'log-1', 'user-1')).rejects.toMatchObject({ code: 'FOOD_LOG_NOT_FOUND' });
    await expect(useCase.update('member-1', 'gym-1', 'log-1', { calories: 2 }, 'user-1')).rejects.toMatchObject({
      code: 'FOOD_LOG_NOT_FOUND',
    });
  });
});
