import { CreateCustomBadgeUseCase } from './create-custom-badge.use-case';
import { BadgeCategory, Permission } from '../../../../common/enums';
import type { BadgesRepository } from '../../infrastructure/persistence/badges.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { createCustomBadge: jest.fn() } as unknown as jest.Mocked<BadgesRepository>;
const manager = (permissions: string[] = [Permission.BADGES_MANAGE]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});
const input = { name: 'Early Bird', icon: 'sunrise', color: '#ffaa00' };

describe('CreateCustomBadgeUseCase', () => {
  const useCase = new CreateCustomBadgeUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.createCustomBadge.mockResolvedValue({ id: 'cb-1' } as never);
  });

  it('creates the badge for this gym as loyalty by default, recording who made it', async () => {
    await expect(useCase.execute('gym-1', input, manager())).resolves.toEqual({ id: 'cb-1' });
    expect(repo.createCustomBadge).toHaveBeenCalledWith('gym-1', {
      ...input,
      category: BadgeCategory.LOYALTY,
      createdByUserId: 'user-1',
    });
  });

  it('keeps a category that was chosen', async () => {
    await useCase.execute('gym-1', { ...input, category: BadgeCategory.STRENGTH }, manager());
    expect(repo.createCustomBadge).toHaveBeenCalledWith('gym-1', expect.objectContaining({ category: BadgeCategory.STRENGTH }));
  });

  it('refuses a caller without badges.manage, and another gym', async () => {
    await expect(useCase.execute('gym-1', input, manager([]))).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(useCase.execute('gym-2', input, manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.createCustomBadge).not.toHaveBeenCalled();
  });
});
