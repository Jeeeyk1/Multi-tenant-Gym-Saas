import { GetMemberUseCase } from './get-member.use-case';
import { Permission } from '../../../../common/enums';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { findMemberById: jest.fn(), getGymTimezone: jest.fn() } as unknown as jest.Mocked<MembersRepository>;
const staff = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-staff',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

const fullMember = {
  id: 'member-1',
  status: 'ACTIVE',
  membershipNumber: 'GYM-0001',
  expiryDate: new Date('2099-12-31'),
  user: { id: 'user-1', fullName: 'Ana Cruz', email: 'ana@gym.test', phone: '0917' },
};

describe('GetMemberUseCase', () => {
  const useCase = new GetMemberUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberById.mockResolvedValue(fullMember as never);
    repo.getGymTimezone.mockResolvedValue('Asia/Manila');
  });

  it("reports an ACTIVE membership past its expiry date in the gym's day as EXPIRED (server in UTC)", async () => {
    jest.useFakeTimers({ now: new Date('2026-12-22T19:00:00Z') }); // 03:00 Manila, Dec 23
    try {
      repo.findMemberById.mockResolvedValue({ ...fullMember, expiryDate: new Date('2026-12-22') } as never);
      await expect(useCase.execute('gym-1', 'member-1', staff([Permission.MEMBERS_VIEW]))).resolves.toMatchObject({
        status: 'EXPIRED',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('returns the full record to staff with members.details', async () => {
    await expect(
      useCase.execute('gym-1', 'member-1', staff([Permission.MEMBERS_VIEW, Permission.MEMBERS_DETAILS])),
    ).resolves.toEqual(fullMember);
    expect(repo.findMemberById).toHaveBeenCalledWith('member-1', 'gym-1');
  });

  it('returns only name and status to a trainer with members.view', async () => {
    await expect(useCase.execute('gym-1', 'member-1', staff([Permission.MEMBERS_VIEW]))).resolves.toEqual({
      id: 'member-1',
      status: 'ACTIVE',
      user: { id: 'user-1', fullName: 'Ana Cruz' },
    });
  });

  it('answers not found for a member of another gym', async () => {
    repo.findMemberById.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'member-x', staff([Permission.MEMBERS_VIEW]))).rejects.toMatchObject({
      code: 'MEMBER_NOT_FOUND',
    });
  });

  it('refuses a caller without members.view, and another gym', async () => {
    await expect(useCase.execute('gym-1', 'member-1', staff([]))).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(useCase.execute('gym-2', 'member-1', staff([Permission.MEMBERS_VIEW]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.findMemberById).not.toHaveBeenCalled();
  });
});
