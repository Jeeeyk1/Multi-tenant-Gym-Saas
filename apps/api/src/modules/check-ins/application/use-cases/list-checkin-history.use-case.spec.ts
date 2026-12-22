import { ListCheckinHistoryUseCase } from './list-checkin-history.use-case';
import type { CheckInsRepository } from '../../infrastructure/persistence/check-ins.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const mockRepo = {
  getGymTimezone: jest.fn(),
  listCheckinHistory: jest.fn(),
  countCheckinHistory: jest.fn(),
} as unknown as jest.Mocked<CheckInsRepository>;

const staff: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['STAFF'],
  permissions: ['checkins.view', 'members.details'],
};

// 27 Nov 2026, 10:00 in Manila (UTC+8).
const NOW = new Date('2026-11-27T02:00:00Z');

describe('ListCheckinHistoryUseCase', () => {
  let useCase: ListCheckinHistoryUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListCheckinHistoryUseCase(mockRepo);
    mockRepo.getGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.listCheckinHistory.mockResolvedValue([]);
    mockRepo.countCheckinHistory.mockResolvedValue(0);
  });

  it("starts 'today' at the gym's local midnight", async () => {
    await useCase.execute('gym-1', { days: 1 }, staff, NOW);
    const filters = mockRepo.listCheckinHistory.mock.calls[0][3];
    expect(filters?.since?.toISOString()).toBe('2026-11-26T16:00:00.000Z');
  });

  it('counts back whole local days for a longer window', async () => {
    await useCase.execute('gym-1', { days: 7 }, staff, NOW);
    expect(mockRepo.countCheckinHistory.mock.calls[0][1]?.since?.toISOString()).toBe('2026-11-20T16:00:00.000Z');
  });

  it('has no date filter without days, and only name search for trainers', async () => {
    const trainer = { ...staff, permissions: ['checkins.view'] };
    await useCase.execute('gym-1', { search: 'MBR-1' }, trainer, NOW);
    expect(mockRepo.getGymTimezone).not.toHaveBeenCalled();
    expect(mockRepo.listCheckinHistory).toHaveBeenCalledWith('gym-1', 0, 20, {
      search: 'MBR-1',
      since: undefined,
      memberId: undefined,
      matchDetails: false,
    });
  });

  it("passes one member's id through, for the member detail page", async () => {
    await useCase.execute('gym-1', { memberId: 'm-1', limit: 10 }, staff, NOW);
    expect(mockRepo.listCheckinHistory).toHaveBeenCalledWith('gym-1', 0, 10, expect.objectContaining({ memberId: 'm-1' }));
    expect(mockRepo.countCheckinHistory).toHaveBeenCalledWith('gym-1', expect.objectContaining({ memberId: 'm-1' }));
  });
});
