import { ListStaffUseCase } from './list-staff.use-case';
import { Permission, StaffListEntryKind } from '../../../../common/enums';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listStaff: jest.fn() } as unknown as jest.Mocked<StaffRepository>;
const invitations = { listOpen: jest.fn() } as unknown as jest.Mocked<StaffInvitationsRepository>;
const caller = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

const invitation = (id: string, expiresAt: Date) => ({
  id,
  email: `${id}@example.com`,
  fullName: 'Typed Name',
  phone: null,
  role: 'STAFF',
  expiresAt,
  createdAt: new Date('2026-12-01T00:00:00Z'),
});

describe('ListStaffUseCase', () => {
  const useCase = new ListStaffUseCase(repo, invitations);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.listStaff.mockResolvedValue([{ id: 'staff-1' }] as never);
    invitations.listOpen.mockResolvedValue([]);
  });

  it.each([[Permission.STAFF_VIEW], [Permission.STAFF_MANAGE]])('lists the gym staff for a caller with %s', async (p) => {
    await expect(useCase.execute('gym-1', caller([p]))).resolves.toEqual([{ id: 'staff-1', kind: StaffListEntryKind.STAFF }]);
    expect(repo.listStaff).toHaveBeenCalledWith('gym-1');
    expect(invitations.listOpen).toHaveBeenCalledWith('gym-1');
  });

  it('lists open invitations after the staff, marking the ones that ran out', async () => {
    const future = new Date(Date.now() + 86_400_000);
    const past = new Date(Date.now() - 1000);
    invitations.listOpen.mockResolvedValue([invitation('inv-1', future), invitation('inv-2', past)]);

    const list = await useCase.execute('gym-1', caller([Permission.STAFF_MANAGE]));

    expect(list.map((e) => [e.kind, e.id])).toEqual([
      [StaffListEntryKind.STAFF, 'staff-1'],
      [StaffListEntryKind.INVITATION, 'inv-1'],
      [StaffListEntryKind.INVITATION, 'inv-2'],
    ]);
    expect(list[1]).toMatchObject({ fullName: 'Typed Name', expired: false });
    expect(list[2]).toMatchObject({ expired: true });
  });

  it('refuses a caller with neither permission, and another gym', async () => {
    await expect(useCase.execute('gym-1', caller([Permission.MEMBERS_VIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', caller([Permission.STAFF_VIEW]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.listStaff).not.toHaveBeenCalled();
    expect(invitations.listOpen).not.toHaveBeenCalled();
  });
});
