import { DeloadWeeksUseCase } from './deload-weeks.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findMemberByUserId: jest.fn(),
  findGymTimezone: jest.fn(),
  listDeloadWeeks: jest.fn(),
  addDeloadWeekIfAllowed: jest.fn(),
  removeDeloadWeek: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;
const mockBadges = { checkAuto: jest.fn() } as unknown as jest.Mocked<BadgesService>;
const memberCaller: AuthenticatedUser = { type: 'gym', sub: 'member-user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

// Wednesday Dec 2, 2026 in Manila: this week starts Nov 30, last week Nov 23.
const NOW = new Date('2026-12-02T03:00:00Z');

let nearby: string[] = [];

describe('DeloadWeeksUseCase', () => {
  const useCase = new DeloadWeeksUseCase(mockRepo, mockBadges);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' });
    mockRepo.findGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.listDeloadWeeks.mockResolvedValue([]);
    // Behaves like the locked check-and-insert: runs the rule against `nearby` (empty unless a test sets it).
    mockRepo.addDeloadWeekIfAllowed.mockImplementation(async (_g, _m, _monday, _window, allowed) => allowed(nearby));
    nearby = [];
  });

  afterEach(() => jest.useRealTimers());

  it('lists the weeks and which ones can be marked', async () => {
    mockRepo.listDeloadWeeks.mockResolvedValue(['2026-11-09']);

    const result = await useCase.list('gym-1', memberCaller);

    // Nov 9 is 3 weeks before Nov 30 and 2 before Nov 23: neither can be marked yet.
    expect(result).toEqual({
      currentWeek: '2026-11-30',
      previousWeek: '2026-11-23',
      weeks: ['2026-11-09'],
      canMarkCurrent: false,
      canMarkPrevious: false,
      nextAvailableWeek: '2026-12-07',
      windowWeeks: 4,
    });
  });

  it('marks last week and re-checks badges', async () => {
    await useCase.mark('gym-1', '2026-11-23', memberCaller);

    expect(mockRepo.addDeloadWeekIfAllowed).toHaveBeenCalledWith(
      'gym-1',
      'member-1',
      '2026-11-23',
      { from: '2026-11-02', to: '2026-12-14' },
      expect.any(Function),
    );
    expect(mockBadges.checkAuto).toHaveBeenCalledWith('member-1', 'gym-1', ['OVERLOAD_WEEKS']);
  });

  it('refuses a second deload within 4 weeks', async () => {
    nearby = ['2026-11-16'];

    await expect(useCase.mark('gym-1', '2026-11-30', memberCaller)).rejects.toMatchObject({
      code: 'DELOAD_LIMIT_REACHED',
    });
    expect(mockBadges.checkAuto).not.toHaveBeenCalled();
  });

  it('unmarks only this week', async () => {
    mockRepo.removeDeloadWeek.mockResolvedValue(true);

    await useCase.unmark('gym-1', '2026-11-30', memberCaller);

    expect(mockRepo.removeDeloadWeek).toHaveBeenCalledWith('member-1', '2026-11-30');
  });

  it("returns 404 when this week isn't a deload week", async () => {
    mockRepo.removeDeloadWeek.mockResolvedValue(false);

    await expect(useCase.unmark('gym-1', '2026-11-30', memberCaller)).rejects.toMatchObject({ code: 'DELOAD_WEEK_NOT_FOUND' });
  });

  it('rejects a token for another gym', async () => {
    await expect(useCase.mark('gym-2', '2026-11-30', memberCaller)).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
  });

  it('refuses a week other than this week or last week, so a stale screen cannot mark the wrong one', async () => {
    await expect(useCase.mark('gym-1', '2026-11-16', memberCaller)).rejects.toMatchObject({ code: 'DELOAD_WEEK_NOT_ALLOWED' });
    await expect(useCase.unmark('gym-1', '2026-11-23', memberCaller)).rejects.toMatchObject({ code: 'DELOAD_WEEK_NOT_ALLOWED' });
    expect(mockRepo.addDeloadWeekIfAllowed).not.toHaveBeenCalled();
    expect(mockRepo.removeDeloadWeek).not.toHaveBeenCalled();
  });

  it('can mark this week when the last deload is 4 weeks back, with no next date to show', async () => {
    mockRepo.listDeloadWeeks.mockResolvedValue(['2026-11-02']);

    const result = await useCase.list('gym-1', memberCaller);

    expect(result).toMatchObject({ canMarkCurrent: true, nextAvailableWeek: null });
  });
});
