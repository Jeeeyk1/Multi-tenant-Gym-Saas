import { ListMyCheckInsUseCase } from './list-my-checkins.use-case';
import { Permission } from '../../../../common/enums';
import type { CheckInsRepository } from '../../infrastructure/persistence/check-ins.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listCheckinsByUserId: jest.fn() } as unknown as jest.Mocked<CheckInsRepository>;
const member = (permissions: string[] = [Permission.CHECKINS_SELF]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MEMBER'],
  permissions,
});

describe('ListMyCheckInsUseCase', () => {
  const useCase = new ListMyCheckInsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listCheckinsByUserId.mockResolvedValue([{ id: 'ci-1' }] as never);
  });

  it("lists the caller's own check-ins at this gym, 20 by default", async () => {
    await expect(useCase.execute('gym-1', {}, member())).resolves.toEqual([{ id: 'ci-1' }]);
    expect(repo.listCheckinsByUserId).toHaveBeenCalledWith('gym-1', 'user-1', 20);
  });

  it.each([
    [500, 100],
    [0, 1],
    [35, 35],
  ])('keeps a limit of %i within range (%i)', async (limit, expected) => {
    await useCase.execute('gym-1', { limit }, member());
    expect(repo.listCheckinsByUserId).toHaveBeenCalledWith('gym-1', 'user-1', expected);
  });

  it('refuses a caller without checkins.self, and another gym', async () => {
    await expect(useCase.execute('gym-1', {}, member([Permission.CHECKINS_VIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', {}, member())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.listCheckinsByUserId).not.toHaveBeenCalled();
  });
});
