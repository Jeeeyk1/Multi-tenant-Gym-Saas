import { ListRenewalsDueUseCase } from './list-renewals-due.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { RenewalDueRange } from '../../../../common/enums';

const mockRepo = {
  getGymTimezone: jest.fn(),
  listRenewalsDue: jest.fn(),
  countRenewalsDue: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;

const staff: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['STAFF'],
  permissions: ['members.view', 'members.details', 'members.renew'],
};

// 21 Dec 2026, 23:30 UTC is already 22 Dec in Manila (UTC+8).
const NOW = new Date('2026-12-21T23:30:00Z');

const row = {
  id: 'm-1',
  membershipNumber: 'MBR-1',
  status: 'ACTIVE',
  expiryDate: new Date('2026-12-24T00:00:00Z'),
  user: { id: 'u-1', fullName: 'Jo Lim' },
  membershipPlan: { id: 'p-1', name: 'Monthly', type: 'MONTHLY', price: '1500', durationDays: 30 },
  checkIns: [{ checkedInAt: new Date('2026-12-20T10:00:00Z') }],
};

describe('ListRenewalsDueUseCase', () => {
  let useCase: ListRenewalsDueUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListRenewalsDueUseCase(mockRepo);
    mockRepo.getGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.listRenewalsDue.mockResolvedValue([row] as never);
    mockRepo.countRenewalsDue.mockResolvedValue(1);
  });

  it("covers the next 14 and last 30 days of the gym's calendar by default", async () => {
    const result = await useCase.execute('gym-1', {}, staff, NOW);

    const windows = {
      expiring: { from: '2026-12-22', to: '2027-01-04' },
      expired: { from: '2026-11-22', to: '2026-12-21' },
    };
    expect(mockRepo.listRenewalsDue).toHaveBeenCalledWith('gym-1', windows, 0, 25);
    expect(mockRepo.countRenewalsDue).toHaveBeenCalledWith('gym-1', windows);
    expect(result).toEqual({
      range: RenewalDueRange.ALL,
      today: '2026-12-22',
      data: [
        {
          id: 'm-1',
          membershipNumber: 'MBR-1',
          status: 'ACTIVE',
          expiryDate: '2026-12-24',
          user: { id: 'u-1', fullName: 'Jo Lim' },
          membershipPlan: { id: 'p-1', name: 'Monthly', type: 'MONTHLY', price: '1500', durationDays: 30 },
          lastCheckInAt: new Date('2026-12-20T10:00:00Z'),
        },
      ],
      meta: { total: 1, page: 1, limit: 25, totalPages: 1 },
    });
  });

  // BUG-0200: the expiry job hasn't written EXPIRED yet, but the membership ended yesterday in Manila.
  it('reports an ACTIVE row whose expiry date has passed as EXPIRED', async () => {
    mockRepo.listRenewalsDue.mockResolvedValue([
      { ...row, id: 'lapsed', expiryDate: new Date('2026-12-21T00:00:00Z') },
      { ...row, id: 'today', expiryDate: new Date('2026-12-22T00:00:00Z') },
      { ...row, id: 'stored', status: 'EXPIRED', expiryDate: new Date('2026-12-01T00:00:00Z') },
    ] as never);
    const result = await useCase.execute('gym-1', {}, staff, NOW);
    expect(result.data.map((m) => [m.id, m.status])).toEqual([
      ['lapsed', 'EXPIRED'],
      ['today', 'ACTIVE'],
      ['stored', 'EXPIRED'],
    ]);
  });

  it('gives a null last visit to a member who never came', async () => {
    mockRepo.listRenewalsDue.mockResolvedValue([{ ...row, checkIns: [] }] as never);
    const result = await useCase.execute('gym-1', {}, staff, NOW);
    expect(result.data[0].lastCheckInAt).toBeNull();
  });

  it('pages and caps the limit at 100', async () => {
    await useCase.execute('gym-1', { range: RenewalDueRange.EXPIRED, page: 3, limit: 500 }, staff, NOW);
    expect(mockRepo.listRenewalsDue).toHaveBeenCalledWith(
      'gym-1',
      { expired: { from: '2026-11-22', to: '2026-12-21' } },
      200,
      100,
    );
  });

  it('requires members.details', async () => {
    const noDetails = { ...staff, permissions: ['members.view', 'members.renew'] };
    await expect(useCase.execute('gym-1', {}, noDetails, NOW)).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(mockRepo.listRenewalsDue).not.toHaveBeenCalled();
  });

  it('rejects a token for another gym', async () => {
    await expect(useCase.execute('gym-2', {}, staff, NOW)).rejects.toBeDefined();
    expect(mockRepo.listRenewalsDue).not.toHaveBeenCalled();
  });
});
