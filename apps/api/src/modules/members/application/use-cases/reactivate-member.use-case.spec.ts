import { ReactivateMemberUseCase } from './reactivate-member.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { localDate } from '../../../../common/time/local-date';

const mockRepo = {
  findMemberById: jest.fn(),
  getGymTimezone: jest.fn(),
  updateStatusIf: jest.fn(),
} as unknown as jest.Mocked<MembersRepository>;

const gymCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'staff-1',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions: ['members.edit'],
};

const DAY = 86_400_000;
const future = new Date(Date.now() + 30 * DAY);
const past = new Date(Date.now() - 3 * DAY);

const suspendedMember = { id: 'member-1', gymId: 'gym-1', status: 'SUSPENDED', expiryDate: future, user: { id: 'user-1' } };
const activeMember = { ...suspendedMember, status: 'ACTIVE' };

describe('ReactivateMemberUseCase', () => {
  let useCase: ReactivateMemberUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ReactivateMemberUseCase(mockRepo);
    mockRepo.findMemberById.mockResolvedValue(suspendedMember as any);
    mockRepo.getGymTimezone.mockResolvedValue('Asia/Manila');
    mockRepo.updateStatusIf.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' } as any);
  });

  it('reactivates a suspended member', async () => {
    await useCase.execute('gym-1', 'member-1', gymCaller);
    expect(mockRepo.updateStatusIf).toHaveBeenCalledWith('member-1', 'gym-1', 'ACTIVE', ['SUSPENDED', 'EXPIRED']);
  });

  it('reactivates an EXPIRED member whose expiry date is still ahead (e.g. the date was corrected)', async () => {
    mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, status: 'EXPIRED' } as any);
    await useCase.execute('gym-1', 'member-1', gymCaller);
    expect(mockRepo.updateStatusIf).toHaveBeenCalledWith('member-1', 'gym-1', 'ACTIVE', ['SUSPENDED', 'EXPIRED']);
  });

  it('reactivates a member whose membership runs out today', async () => {
    // A DATE column reads as UTC midnight of the date; today is the gym's (Manila) date.
    const today = new Date(`${localDate(new Date(), 'Asia/Manila')}T00:00:00Z`);
    mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, expiryDate: today } as any);
    await useCase.execute('gym-1', 'member-1', gymCaller);
    expect(mockRepo.updateStatusIf).toHaveBeenCalledWith('member-1', 'gym-1', 'ACTIVE', ['SUSPENDED', 'EXPIRED']);
  });

  it('refuses an expired member whose expiry date has passed: a renewal brings them back', async () => {
    mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, status: 'EXPIRED', expiryDate: past } as any);
    await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({ code: 'MEMBERSHIP_EXPIRED' });
    expect(mockRepo.updateStatusIf).not.toHaveBeenCalled();
  });

  it('refuses a suspended member whose expiry date has passed while suspended', async () => {
    mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, expiryDate: past } as any);
    await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({ code: 'MEMBERSHIP_EXPIRED' });
    expect(mockRepo.updateStatusIf).not.toHaveBeenCalled();
  });

  describe('at a fixed clock, server in UTC, gym in Asia/Manila', () => {
    afterEach(() => jest.useRealTimers());

    it('refuses at 03:00 Manila the day after the expiry date (still the expiry date in UTC)', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-22T19:00:00Z'));
      mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, expiryDate: new Date('2026-12-22') } as any);
      await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({ code: 'MEMBERSHIP_EXPIRED' });
      expect(mockRepo.updateStatusIf).not.toHaveBeenCalled();
    });

    it('reactivates on the expiry day itself, at 23:00 Manila', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-22T15:00:00Z'));
      mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, expiryDate: new Date('2026-12-22') } as any);
      await useCase.execute('gym-1', 'member-1', gymCaller);
      expect(mockRepo.updateStatusIf).toHaveBeenCalledWith('member-1', 'gym-1', 'ACTIVE', ['SUSPENDED', 'EXPIRED']);
    });

    it('answers MEMBERSHIP_EXPIRED, not ALREADY_ACTIVE, for an ACTIVE row past its expiry date (job not run yet)', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-22T19:00:00Z'));
      mockRepo.findMemberById.mockResolvedValue({ ...activeMember, expiryDate: new Date('2026-12-22') } as any);
      await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({ code: 'MEMBERSHIP_EXPIRED' });
    });
  });

  it('throws NotFoundError when member not found', async () => {
    mockRepo.findMemberById.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-99', gymCaller)).rejects.toMatchObject({
      code: 'MEMBER_NOT_FOUND',
    });
  });

  it('throws ConflictError when member is already active', async () => {
    mockRepo.findMemberById.mockResolvedValue(activeMember as any);
    await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({
      code: 'ALREADY_ACTIVE',
    });
  });

  it('throws ForbiddenError when caller lacks members.edit permission', async () => {
    const limited: AuthenticatedUser = { ...gymCaller, permissions: ['members.view'] };
    await expect(useCase.execute('gym-1', 'member-1', limited)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('throws ForbiddenError when gym-level caller targets another gym', async () => {
    await expect(useCase.execute('gym-2', 'member-1', gymCaller)).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
  });

  it('refuses a member who deleted their account', async () => {
    mockRepo.findMemberById.mockResolvedValue({ ...suspendedMember, status: 'DELETED' } as never);
    await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({ code: 'MEMBER_DELETED' });
    expect(mockRepo.updateStatusIf).not.toHaveBeenCalled();
  });

  it('answers 409 when the status changed between the check and the update', async () => {
    mockRepo.updateStatusIf.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-1', gymCaller)).rejects.toMatchObject({ code: 'MEMBER_STATUS_CHANGED' });
  });
});
