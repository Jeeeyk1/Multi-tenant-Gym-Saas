import { GetMyPrsUseCase } from './get-my-prs.use-case';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  getMyPrs: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;

const member: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('GetMyPrsUseCase', () => {
  const useCase = new GetMyPrsUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("returns the PRs of the caller's membership at this gym", async () => {
    repo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);
    repo.getMyPrs.mockResolvedValue([{ exerciseId: 'ex-1', bestWeightKg: 100 }] as never);

    await expect(useCase.execute('gym-1', member)).resolves.toEqual([{ exerciseId: 'ex-1', bestWeightKg: 100 }]);
    expect(repo.findMemberByUserId).toHaveBeenCalledWith('user-1', 'gym-1');
    expect(repo.getMyPrs).toHaveBeenCalledWith('member-1', 'gym-1');
  });

  it('answers not found when the caller has no membership here', async () => {
    repo.findMemberByUserId.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', member)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(repo.getMyPrs).not.toHaveBeenCalled();
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findMemberByUserId).not.toHaveBeenCalled();
  });
});
