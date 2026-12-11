import { GetWorkoutCalendarUseCase } from './get-workout-calendar.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findMemberByUserId: jest.fn(),
  findGymTimezone: jest.fn(),
  summarizeSessionsByDay: jest.fn(),
  listDeloadWeeks: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;
const mockBadges = { overloadWeekStreak: jest.fn() } as unknown as jest.Mocked<BadgesService>;

const memberCaller: AuthenticatedUser = { type: 'gym', sub: 'member-user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('GetWorkoutCalendarUseCase', () => {
  const useCase = new GetWorkoutCalendarUseCase(mockRepo, mockBadges);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' });
    mockRepo.findGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.listDeloadWeeks.mockResolvedValue(['2026-11-30']);
    mockBadges.overloadWeekStreak.mockResolvedValue(3);
  });

  it("summarises the caller's month in the gym's timezone", async () => {
    const day = {
      date: '2026-12-01',
      sessions: 1,
      minutes: 62,
      improvedExercises: 2,
      sessionList: [
        { id: 'session-1', workoutType: 'Strength', startedAt: '2026-12-01T01:00:00+00:00', localTime: '09:00', durationMinutes: 62 },
      ],
    };
    mockRepo.summarizeSessionsByDay.mockResolvedValue([day]);

    const result = await useCase.execute('gym-1', '2026-12', memberCaller);

    expect(mockRepo.findGymTimezone).toHaveBeenCalledWith('gym-1');
    expect(mockRepo.summarizeSessionsByDay).toHaveBeenCalledWith('member-1', '2026-12', 'Asia/Manila');
    expect(mockRepo.listDeloadWeeks).toHaveBeenCalledWith('member-1', '2026-11-30', '2026-12-31');
    expect(mockBadges.overloadWeekStreak).toHaveBeenCalledWith('member-1', 'Asia/Manila', result.today);
    expect(result).toEqual({
      month: '2026-12',
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      days: [day],
      deloadWeeks: ['2026-11-30'],
      overloadWeekStreak: 3,
    });
  });

  it('rejects a token for another gym', async () => {
    await expect(useCase.execute('gym-2', '2026-12', memberCaller)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(mockRepo.summarizeSessionsByDay).not.toHaveBeenCalled();
    expect(mockBadges.overloadWeekStreak).not.toHaveBeenCalled();
  });
});
