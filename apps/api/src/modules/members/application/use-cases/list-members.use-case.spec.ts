import { ListMembersUseCase } from './list-members.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { MemberStatus } from '../../../../common/enums';

const mockRepo = {
  listMembers: jest.fn(),
  countMembers: jest.fn(),
  getGymTimezone: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;

const staff: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['STAFF'],
  permissions: ['members.view', 'members.details'],
};
const trainer: AuthenticatedUser = { ...staff, sub: 'trainer-1', roles: ['TRAINER'], permissions: ['members.view'] };

describe('ListMembersUseCase', () => {
  let useCase: ListMembersUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListMembersUseCase(mockRepo);
    mockRepo.listMembers.mockResolvedValue([]);
    mockRepo.countMembers.mockResolvedValue(0);
    mockRepo.getGymTimezone.mockResolvedValue('Asia/Manila');
  });

  // 2026-12-10 23:30 UTC is already 2026-12-11 in Manila.
  const now = new Date('2026-12-10T23:30:00Z');

  it("passes search and status with the gym's today, and lets staff match on details", async () => {
    await useCase.execute('gym-1', { page: 2, limit: 20, search: 'jo', status: MemberStatus.EXPIRED }, staff, now);

    const filters = { search: 'jo', status: MemberStatus.EXPIRED, today: '2026-12-11', matchDetails: true };
    expect(mockRepo.listMembers).toHaveBeenCalledWith('gym-1', 20, 20, filters);
    expect(mockRepo.countMembers).toHaveBeenCalledWith('gym-1', filters);
  });

  it('only lets trainers search by name', async () => {
    await useCase.execute('gym-1', { search: '@gmail.com' }, trainer, now);
    expect(mockRepo.listMembers).toHaveBeenCalledWith('gym-1', 0, 20, {
      search: '@gmail.com',
      status: undefined,
      today: '2026-12-11',
      matchDetails: false,
    });
  });

  // BUG-0200: the hourly expiry job hasn't written EXPIRED yet, but the membership ended yesterday (Manila).
  it("reports an ACTIVE row past its expiry date as EXPIRED, and one ending today as ACTIVE", async () => {
    const row = (id: string, expiry: string) => ({
      id,
      status: MemberStatus.ACTIVE,
      expiryDate: new Date(`${expiry}T00:00:00Z`),
      user: { id: `u-${id}`, fullName: id },
    });
    mockRepo.listMembers.mockResolvedValue([row('lapsed', '2026-12-10'), row('today', '2026-12-11')] as never);

    const result = await useCase.execute('gym-1', {}, staff, now);
    expect(result.data.map((m) => m.status)).toEqual([MemberStatus.EXPIRED, MemberStatus.ACTIVE]);

    // Trainers see only a name and a status: the effective one too.
    const forTrainer = await useCase.execute('gym-1', {}, trainer, now);
    expect(forTrainer.data[0]).toEqual({ id: 'lapsed', status: MemberStatus.EXPIRED, user: { id: 'u-lapsed', fullName: 'lapsed' } });
  });

  it('returns the total from the count, not the page length', async () => {
    mockRepo.listMembers.mockResolvedValue([]);
    mockRepo.countMembers.mockResolvedValue(26);

    const result = await useCase.execute('gym-1', { limit: 1 }, staff);

    expect(result.meta).toEqual({ total: 26, page: 1, limit: 1, totalPages: 26 });
  });

  describe('expiringWithinDays', () => {
    it("lists active members expiring in the window, in the gym's local dates", async () => {
      await useCase.execute('gym-1', { expiringWithinDays: 7 }, staff, now);

      const filters = {
        search: undefined,
        status: MemberStatus.ACTIVE,
        today: '2026-12-11',
        matchDetails: true,
        expiryFrom: '2026-12-11',
        expiryTo: '2026-12-17',
      };
      expect(mockRepo.getGymTimezone).toHaveBeenCalledWith('gym-1');
      expect(mockRepo.listMembers).toHaveBeenCalledWith('gym-1', 0, 20, filters);
      expect(mockRepo.countMembers).toHaveBeenCalledWith('gym-1', filters);
    });

    it('a one-day window is today only', async () => {
      await useCase.execute('gym-1', { expiringWithinDays: 1 }, staff, now);
      expect(mockRepo.countMembers).toHaveBeenCalledWith(
        'gym-1',
        expect.objectContaining({ expiryFrom: '2026-12-11', expiryTo: '2026-12-11' }),
      );
    });

    it('refuses trainers, who may not see expiry dates', async () => {
      await expect(useCase.execute('gym-1', { expiringWithinDays: 7 }, trainer, now)).rejects.toMatchObject({
        code: 'PERMISSION_DENIED',
      });
      expect(mockRepo.listMembers).not.toHaveBeenCalled();
    });

    it('leaves the expiry window out when not asked', async () => {
      await useCase.execute('gym-1', {}, staff, now);
      expect(mockRepo.listMembers).toHaveBeenCalledWith('gym-1', 0, 20, {
        search: undefined,
        status: undefined,
        today: '2026-12-11',
        matchDetails: true,
      });
    });
  });
});
