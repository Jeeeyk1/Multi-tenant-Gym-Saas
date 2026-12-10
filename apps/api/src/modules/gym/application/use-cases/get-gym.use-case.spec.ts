import { GetGymUseCase } from './get-gym.use-case';
import type { GymRepository } from '../../infrastructure/persistence/gym.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { findById: jest.fn() } as unknown as jest.Mocked<GymRepository>;
const staff: AuthenticatedUser = { sub: 'user-1', type: 'gym', gymId: 'gym-1', roles: ['STAFF'], permissions: [] };
const orgOwner: AuthenticatedUser = { sub: 'owner-1', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };

describe('GetGymUseCase', () => {
  const useCase = new GetGymUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("returns the caller's own gym", async () => {
    repo.findById.mockResolvedValue({ id: 'gym-1', name: 'Iron Temple' } as never);

    await expect(useCase.execute('gym-1', staff)).resolves.toEqual({ id: 'gym-1', name: 'Iron Temple' });
    expect(repo.findById).toHaveBeenCalledWith('gym-1');
  });

  it('lets an org token through (GymAccessGuard scoped it to its gyms)', async () => {
    repo.findById.mockResolvedValue({ id: 'gym-1' } as never);
    await expect(useCase.execute('gym-1', orgOwner)).resolves.toEqual({ id: 'gym-1' });
  });

  it('answers not found for a gym that does not exist', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', staff)).rejects.toMatchObject({ code: 'GYM_NOT_FOUND', statusCode: 404 });
  });

  it("refuses another gym's id before looking it up, so the answer doesn't show whether it exists", async () => {
    await expect(useCase.execute('gym-2', staff)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED', statusCode: 403 });
    expect(repo.findById).not.toHaveBeenCalled();
  });
});
