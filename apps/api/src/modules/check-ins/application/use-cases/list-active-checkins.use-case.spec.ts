import { ListActiveCheckinsUseCase } from './list-active-checkins.use-case';
import { Permission } from '../../../../common/enums';
import type { CheckInsRepository } from '../../infrastructure/persistence/check-ins.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listActiveCheckins: jest.fn() } as unknown as jest.Mocked<CheckInsRepository>;
const staff = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-staff',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});
const rows = () => [{ id: 'ci-1', member: { id: 'm-1', fullName: 'Ana', membershipNumber: 'GYM-0001' } }];

describe('ListActiveCheckinsUseCase', () => {
  const useCase = new ListActiveCheckinsUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listActiveCheckins.mockResolvedValue(rows() as never);
  });

  it("lists the gym's active check-ins with membership numbers for staff with members.details", async () => {
    const result = await useCase.execute('gym-1', staff([Permission.CHECKINS_VIEW, Permission.MEMBERS_DETAILS]));

    expect(repo.listActiveCheckins).toHaveBeenCalledWith('gym-1');
    expect(result).toEqual(rows());
  });

  it('removes membership numbers for staff without members.details', async () => {
    const result = await useCase.execute('gym-1', staff([Permission.CHECKINS_VIEW]));
    expect(result[0].member).toEqual({ id: 'm-1', fullName: 'Ana' });
  });

  it('refuses a caller without checkins.view, and another gym', async () => {
    await expect(useCase.execute('gym-1', staff([Permission.CHECKINS_SELF]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', staff([Permission.CHECKINS_VIEW]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.listActiveCheckins).not.toHaveBeenCalled();
  });
});
