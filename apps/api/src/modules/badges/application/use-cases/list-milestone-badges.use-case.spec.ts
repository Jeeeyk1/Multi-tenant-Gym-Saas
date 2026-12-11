import { ListMilestoneBadgesUseCase } from './list-milestone-badges.use-case';
import type { BadgesRepository } from '../../infrastructure/persistence/badges.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listMilestoneBadges: jest.fn() } as unknown as jest.Mocked<BadgesRepository>;
const member: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('ListMilestoneBadgesUseCase', () => {
  const useCase = new ListMilestoneBadgesUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("lists the badges of the gym in the URL", async () => {
    repo.listMilestoneBadges.mockResolvedValue([{ id: 'b-1' }] as never);

    await expect(useCase.execute('gym-1', member)).resolves.toEqual([{ id: 'b-1' }]);
    expect(repo.listMilestoneBadges).toHaveBeenCalledWith('gym-1');
  });

  it('refuses a token for another gym without reading anything', () => {
    expect(() => useCase.execute('gym-2', member)).toThrow(expect.objectContaining({ code: 'GYM_ACCESS_DENIED' }));
    expect(repo.listMilestoneBadges).not.toHaveBeenCalled();
  });
});
