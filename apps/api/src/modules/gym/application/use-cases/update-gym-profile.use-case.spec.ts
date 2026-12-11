import { UpdateGymProfileUseCase } from './update-gym-profile.use-case';
import { Permission } from '../../../../common/enums';
import type { GymRepository } from '../../infrastructure/persistence/gym.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { updateProfile: jest.fn() } as unknown as jest.Mocked<GymRepository>;
const manager = (permissions: string[] = [Permission.GYM_SETTINGS]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});

describe('UpdateGymProfileUseCase', () => {
  const useCase = new UpdateGymProfileUseCase(repo);
  const input = { description: 'Open 24/7', primaryColor: '#112233' };

  beforeEach(() => jest.clearAllMocks());

  it('updates the gym in the URL for someone with gym.settings', async () => {
    repo.updateProfile.mockResolvedValue({ id: 'gym-1', ...input } as never);

    await expect(useCase.execute('gym-1', input, manager())).resolves.toMatchObject({ id: 'gym-1' });
    expect(repo.updateProfile).toHaveBeenCalledWith('gym-1', input);
  });

  it('lets an org owner update their gym', async () => {
    const owner: AuthenticatedUser = { sub: 'o-1', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };
    await useCase.execute('gym-1', input, owner);
    expect(repo.updateProfile).toHaveBeenCalledWith('gym-1', input);
  });

  it('refuses staff without gym.settings, and another gym', async () => {
    await expect(useCase.execute('gym-1', input, manager([Permission.MEMBERS_EDIT]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', input, manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.updateProfile).not.toHaveBeenCalled();
  });
});
