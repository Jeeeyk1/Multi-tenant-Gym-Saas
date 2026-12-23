import { GetMyMemberUseCase } from './get-my-member.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { findFullMemberByUserId: jest.fn(), getGymTimezone: jest.fn() } as unknown as jest.Mocked<MembersRepository>;
const member: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('GetMyMemberUseCase', () => {
  const useCase = new GetMyMemberUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.getGymTimezone.mockResolvedValue('Asia/Manila');
  });
  afterEach(() => jest.useRealTimers());

  it("returns the caller's membership here with the plan under `plan`", async () => {
    repo.findFullMemberByUserId.mockResolvedValue({
      id: 'member-1',
      status: 'ACTIVE',
      expiryDate: new Date('2099-12-31'),
      membershipPlan: { id: 'plan-1', name: 'Monthly' },
    } as never);

    await expect(useCase.execute('gym-1', member)).resolves.toEqual({
      id: 'member-1',
      status: 'ACTIVE',
      expiryDate: new Date('2099-12-31'),
      plan: { id: 'plan-1', name: 'Monthly' },
    });
    expect(repo.findFullMemberByUserId).toHaveBeenCalledWith('gym-1', 'user-1');
  });

  describe('at a fixed clock, server in UTC, gym in Asia/Manila (BUG-0195)', () => {
    const ending = (expiryDate: string) =>
      repo.findFullMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE', expiryDate: new Date(expiryDate) } as never);

    it('reports EXPIRED from 00:00 Manila the day after the expiry date, before the nightly job runs', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-22T16:00:00Z') }); // 00:00 Manila, Dec 23
      ending('2026-12-22');
      await expect(useCase.execute('gym-1', member)).resolves.toMatchObject({ status: 'EXPIRED' });
    });

    it('reports ACTIVE on the expiry day itself', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-22T15:59:00Z') }); // 23:59 Manila, Dec 22
      ending('2026-12-22');
      await expect(useCase.execute('gym-1', member)).resolves.toMatchObject({ status: 'ACTIVE' });
    });
  });

  it('answers not found when the caller has no membership here', async () => {
    repo.findFullMemberByUserId.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', member)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findFullMemberByUserId).not.toHaveBeenCalled();
  });
});
