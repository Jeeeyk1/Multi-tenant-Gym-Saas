import { ListFoodLogsUseCase } from './list-food-logs.use-case';
import type { AiRepository } from '../../infrastructure/persistence/ai.repository';

const repo = {
  findMemberGymTimezone: jest.fn(),
  listFoodLogs: jest.fn(),
} as unknown as jest.Mocked<AiRepository>;

describe('ListFoodLogsUseCase', () => {
  const useCase = new ListFoodLogsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listFoodLogs.mockResolvedValue([{ id: 'log-1' }] as never);
  });

  it("limits a dated list to that day in the gym's timezone", async () => {
    repo.findMemberGymTimezone.mockResolvedValue('Asia/Manila');

    await expect(useCase.execute('member-1', 'gym-1', 10, '2026-12-01')).resolves.toEqual([{ id: 'log-1' }]);
    expect(repo.findMemberGymTimezone).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(repo.listFoodLogs).toHaveBeenCalledWith('member-1', 10, { date: '2026-12-01', timezone: 'Asia/Manila' });
  });

  it('lists the latest 20 logs when no day is given', async () => {
    repo.findMemberGymTimezone.mockResolvedValue('Asia/Manila');

    await useCase.execute('member-1', 'gym-1');
    expect(repo.listFoodLogs).toHaveBeenCalledWith('member-1', 20, undefined);
  });

  it('answers not found for a member who is not in this gym', async () => {
    repo.findMemberGymTimezone.mockResolvedValue(null);

    await expect(useCase.execute('member-1', 'gym-2')).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(repo.listFoodLogs).not.toHaveBeenCalled();
  });
});
