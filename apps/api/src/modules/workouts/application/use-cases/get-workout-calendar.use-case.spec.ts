import { GetWorkoutCalendarUseCase } from './get-workout-calendar.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findMemberByUserId: jest.fn(),
  monthBounds: jest.fn(),
  summarizeSessionsByDay: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;

const memberCaller: AuthenticatedUser = { type: 'gym', sub: 'member-user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('GetWorkoutCalendarUseCase', () => {
  const useCase = new GetWorkoutCalendarUseCase(mockRepo);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE', gym: { timezone: 'Asia/Manila' } });
  });

  it("summarises the caller's month in the gym's timezone", async () => {
    const range = { start: new Date('2026-11-30T16:00:00Z'), end: new Date('2026-12-31T16:00:00Z') };
    mockRepo.monthBounds.mockResolvedValue(range);
    mockRepo.summarizeSessionsByDay.mockResolvedValue([{ date: '2026-12-01', sessions: 1, minutes: 62, improvedExercises: 2 }]);

    const result = await useCase.execute('gym-1', '2026-12', memberCaller);

    expect(mockRepo.monthBounds).toHaveBeenCalledWith('2026-12', 'Asia/Manila');
    expect(mockRepo.summarizeSessionsByDay).toHaveBeenCalledWith('member-1', range, 'Asia/Manila');
    expect(result).toEqual({ month: '2026-12', days: [{ date: '2026-12-01', sessions: 1, minutes: 62, improvedExercises: 2 }] });
  });

  it('rejects a token for another gym', async () => {
    await expect(useCase.execute('gym-2', '2026-12', memberCaller)).rejects.toBeDefined();
    expect(mockRepo.summarizeSessionsByDay).not.toHaveBeenCalled();
  });
});
