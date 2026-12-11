import { ListGymRenewalsUseCase } from './list-gym-renewals.use-case';
import { Permission } from '../../../../common/enums';
import type { RenewalsRepository } from '../../infrastructure/persistence/renewals.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listGymRenewals: jest.fn() } as unknown as jest.Mocked<RenewalsRepository>;
const staff = (permissions: string[] = [Permission.MEMBERS_DETAILS]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

describe('ListGymRenewalsUseCase', () => {
  const useCase = new ListGymRenewalsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listGymRenewals.mockResolvedValue([{ id: 'ren-1' }] as never);
  });

  it("lists the gym's latest renewals, 50 unless told otherwise", async () => {
    await expect(useCase.execute('gym-1', staff())).resolves.toEqual([{ id: 'ren-1' }]);
    expect(repo.listGymRenewals).toHaveBeenCalledWith('gym-1', 50);

    await useCase.execute('gym-1', staff(), 10);
    expect(repo.listGymRenewals).toHaveBeenLastCalledWith('gym-1', 10);
  });

  it('refuses staff without members.details, and another gym', () => {
    expect(() => useCase.execute('gym-1', staff([Permission.MEMBERS_VIEW]))).toThrow(
      expect.objectContaining({ code: 'PERMISSION_DENIED' }),
    );
    expect(() => useCase.execute('gym-2', staff())).toThrow(expect.objectContaining({ code: 'GYM_ACCESS_DENIED' }));
    expect(repo.listGymRenewals).not.toHaveBeenCalled();
  });
});
