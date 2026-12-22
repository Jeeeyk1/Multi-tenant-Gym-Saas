import { ListRenewalsUseCase } from './list-renewals.use-case';
import { Permission } from '../../../../common/enums';
import type { RenewalsRepository } from '../../infrastructure/persistence/renewals.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberForRenewal: jest.fn(),
  listRenewals: jest.fn(),
} as unknown as jest.Mocked<RenewalsRepository>;
const staff = (permissions: string[] = [Permission.MEMBERS_DETAILS]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

describe('ListRenewalsUseCase', () => {
  const useCase = new ListRenewalsUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it("lists a member's renewals once the member is confirmed to be in this gym", async () => {
    repo.findMemberForRenewal.mockResolvedValue({ id: 'member-1' } as never);
    repo.listRenewals.mockResolvedValue([{ id: 'ren-1' }] as never);

    await expect(useCase.execute('gym-1', 'member-1', staff())).resolves.toEqual([{ id: 'ren-1' }]);
    expect(repo.findMemberForRenewal).toHaveBeenCalledWith('member-1', 'gym-1');
    expect(repo.listRenewals).toHaveBeenCalledWith('member-1', 50);
  });

  it('passes a smaller limit through', async () => {
    repo.findMemberForRenewal.mockResolvedValue({ id: 'member-1' } as never);
    repo.listRenewals.mockResolvedValue([] as never);

    await useCase.execute('gym-1', 'member-1', staff(), 5);
    expect(repo.listRenewals).toHaveBeenCalledWith('member-1', 5);
  });

  it("answers not found for another gym's member without reading their renewals", async () => {
    repo.findMemberForRenewal.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', 'member-x', staff())).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    expect(repo.listRenewals).not.toHaveBeenCalled();
  });

  it('refuses staff without members.details, and another gym', async () => {
    await expect(useCase.execute('gym-1', 'member-1', staff([Permission.MEMBERS_VIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', 'member-1', staff())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findMemberForRenewal).not.toHaveBeenCalled();
  });
});
