import { RemoveRoleUseCase } from './remove-role.use-case';
import { ForbiddenError, NotFoundError } from '../../../../common/errors';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { OrgAuthUser, GymAuthUser } from '../../../../common/types/auth.types';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';

const mockRepo = {
  findStaffById: jest.fn(),
  findStaffRoleAssignment: jest.fn(),
  removeRole: jest.fn(),
} as unknown as StaffRepository;
const mockSessions = {
  endGymSessions: jest.fn().mockResolvedValue(undefined),
  disconnectChat: jest.fn(),
} as unknown as SessionRevocationService;

const orgCaller: OrgAuthUser = {
  sub: 'user-org',
  type: 'org',
  organizationId: 'org-1',
  orgRole: 'OWNER',
};

const gymCaller: GymAuthUser = {
  sub: 'user-gym',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions: ['staff.manage'],
};

const stubStaff = {
  id: 'staff-1',
  gymId: 'gym-1',
  userId: 'user-2',
  isActive: true,
  user: { id: 'user-2', email: 'staff@gym.com', fullName: 'Staff' },
  roles: [{ id: 'sr-1', roleId: 'role-1', role: { id: 'role-1', name: 'TRAINER' } }],
};

describe('RemoveRoleUseCase', () => {
  let useCase: RemoveRoleUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new RemoveRoleUseCase(mockRepo, mockSessions);
  });

  it('removes a role assignment from a staff member', async () => {
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue(stubStaff);
    (mockRepo.findStaffRoleAssignment as jest.Mock).mockResolvedValue({ id: 'sr-1' });
    (mockRepo.removeRole as jest.Mock).mockResolvedValue(undefined);

    await useCase.execute('gym-1', 'staff-1', 'role-1', orgCaller);

    expect(mockRepo.removeRole).toHaveBeenCalledWith('staff-1', 'role-1');
    // It was their only role, so their staff sessions end.
    expect(mockSessions.endGymSessions).toHaveBeenCalledWith('user-2', 'gym-1', SessionEndReason.STAFF_NO_ROLES);
  });

  it('keeps the refresh tokens when the staff member still has another role', async () => {
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue({
      ...stubStaff,
      roles: [...stubStaff.roles, { id: 'sr-2', roleId: 'role-2', role: { id: 'role-2', name: 'STAFF' } }],
    });
    (mockRepo.findStaffRoleAssignment as jest.Mock).mockResolvedValue({ id: 'sr-1' });
    (mockRepo.removeRole as jest.Mock).mockResolvedValue(undefined);

    await useCase.execute('gym-1', 'staff-1', 'role-1', orgCaller);

    expect(mockSessions.endGymSessions).not.toHaveBeenCalled();
    // Their chat sockets carry the old permissions, so they are closed.
    expect(mockSessions.disconnectChat).toHaveBeenCalledWith('gym-1', 'user-2', SessionEndReason.ROLE_CHANGED);
  });

  it('throws NotFoundError when staff does not exist in the gym', async () => {
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue(null);

    await expect(
      useCase.execute('gym-1', 'staff-x', 'role-1', orgCaller),
    ).rejects.toThrow(NotFoundError);
    expect(mockRepo.removeRole).not.toHaveBeenCalled();
  });

  it('throws NotFoundError when role is not assigned to this staff member', async () => {
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue(stubStaff);
    (mockRepo.findStaffRoleAssignment as jest.Mock).mockResolvedValue(null);

    await expect(
      useCase.execute('gym-1', 'staff-1', 'role-nonexistent', orgCaller),
    ).rejects.toThrow(NotFoundError);
    expect(mockRepo.removeRole).not.toHaveBeenCalled();
  });

  it('throws ForbiddenError when gym-level caller lacks staff.manage permission', async () => {
    const noPermCaller: GymAuthUser = { ...gymCaller, permissions: [] };

    await expect(
      useCase.execute('gym-1', 'staff-1', 'role-1', noPermCaller),
    ).rejects.toThrow(ForbiddenError);
  });

  it('throws ForbiddenError when gym-level caller targets a different gym', async () => {
    await expect(
      useCase.execute('gym-other', 'staff-1', 'role-1', gymCaller),
    ).rejects.toThrow(ForbiddenError);
  });
});
