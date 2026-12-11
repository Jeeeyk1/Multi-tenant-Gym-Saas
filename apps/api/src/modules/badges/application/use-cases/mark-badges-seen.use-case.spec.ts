import { MarkBadgesSeenUseCase } from './mark-badges-seen.use-case';
import type { BadgesRepository } from '../../infrastructure/persistence/badges.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  markBadgesSeen: jest.fn(),
} as unknown as jest.Mocked<BadgesRepository>;
const member: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('MarkBadgesSeenUseCase', () => {
  const useCase = new MarkBadgesSeenUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("marks the badges seen on the caller's own membership only", async () => {
    repo.findMemberByUserId.mockResolvedValue({ id: 'member-1' } as never);

    await useCase.execute('gym-1', ['mb-1', 'mb-2'], member);
    expect(repo.findMemberByUserId).toHaveBeenCalledWith('gym-1', 'user-1');
    expect(repo.markBadgesSeen).toHaveBeenCalledWith('member-1', 'gym-1', ['mb-1', 'mb-2']);
  });

  it('answers not found when the caller has no membership here', async () => {
    repo.findMemberByUserId.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', ['mb-1'], member)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(repo.markBadgesSeen).not.toHaveBeenCalled();
  });

  it('refuses another gym and org tokens', async () => {
    const owner: AuthenticatedUser = { sub: 'o-1', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };
    await expect(useCase.execute('gym-2', ['mb-1'], member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    await expect(useCase.execute('gym-1', ['mb-1'], owner)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findMemberByUserId).not.toHaveBeenCalled();
  });
});
