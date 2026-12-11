import { GetMyMemberUseCase } from './get-my-member.use-case';
import type { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { findFullMemberByUserId: jest.fn() } as unknown as jest.Mocked<MembersRepository>;
const member: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('GetMyMemberUseCase', () => {
  const useCase = new GetMyMemberUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("returns the caller's membership here with the plan under `plan`", async () => {
    repo.findFullMemberByUserId.mockResolvedValue({
      id: 'member-1',
      status: 'ACTIVE',
      membershipPlan: { id: 'plan-1', name: 'Monthly' },
    } as never);

    await expect(useCase.execute('gym-1', member)).resolves.toEqual({
      id: 'member-1',
      status: 'ACTIVE',
      plan: { id: 'plan-1', name: 'Monthly' },
    });
    expect(repo.findFullMemberByUserId).toHaveBeenCalledWith('gym-1', 'user-1');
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
