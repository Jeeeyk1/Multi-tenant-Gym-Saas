import { ListStaffUseCase } from './list-staff.use-case';
import { Permission } from '../../../../common/enums';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listStaff: jest.fn() } as unknown as jest.Mocked<StaffRepository>;
const caller = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

describe('ListStaffUseCase', () => {
  const useCase = new ListStaffUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listStaff.mockResolvedValue([{ id: 'staff-1' }] as never);
  });

  it.each([[Permission.STAFF_VIEW], [Permission.STAFF_MANAGE]])('lists the gym staff for a caller with %s', async (p) => {
    await expect(useCase.execute('gym-1', caller([p]))).resolves.toEqual([{ id: 'staff-1' }]);
    expect(repo.listStaff).toHaveBeenCalledWith('gym-1');
  });

  it('refuses a caller with neither permission, and another gym', async () => {
    await expect(useCase.execute('gym-1', caller([Permission.MEMBERS_VIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', caller([Permission.STAFF_VIEW]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.listStaff).not.toHaveBeenCalled();
  });
});
