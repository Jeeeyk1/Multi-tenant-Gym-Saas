import { ResendStaffInviteUseCase } from './resend-staff-invite.use-case';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../../common/errors';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { EmailService } from '../../../../common/email/email.service';
import type { GymAuthUser } from '../../../../common/types/auth.types';

const mockRepo = {
  findStaffById: jest.fn(),
  findGymForInvite: jest.fn(),
  userHasPassword: jest.fn(),
  reissueInviteToken: jest.fn(),
} as unknown as StaffRepository;

const mockEmail = {
  sendStaffInvite: jest.fn(),
} as unknown as EmailService;

const caller: GymAuthUser = {
  sub: 'user-owner',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['OWNER'],
  permissions: ['staff.manage'],
};

const pendingStaff = {
  id: 'staff-1',
  gymId: 'gym-1',
  userId: 'user-2',
  isActive: true,
  user: { id: 'user-2', email: 'new@gym.com', fullName: 'New Staff' },
  roles: [{ id: 'r1', roleId: 'role-staff', role: { id: 'role-staff', name: 'STAFF' } }],
};

describe('ResendStaffInviteUseCase', () => {
  let useCase: ResendStaffInviteUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue(pendingStaff);
    (mockRepo.findGymForInvite as jest.Mock).mockResolvedValue({ name: 'Iron Gym', code: 'IRON' });
    (mockRepo.userHasPassword as jest.Mock).mockResolvedValue(false);
    (mockRepo.reissueInviteToken as jest.Mock).mockResolvedValue('new-token');
    (mockEmail.sendStaffInvite as jest.Mock).mockResolvedValue(true);
    useCase = new ResendStaffInviteUseCase(mockRepo, mockEmail);
  });

  it('issues a new link and emails it', async () => {
    const result = await useCase.execute('gym-1', 'staff-1', caller);

    expect(mockRepo.findStaffById).toHaveBeenCalledWith('staff-1', 'gym-1');
    expect(mockRepo.reissueInviteToken).toHaveBeenCalledWith('user-2');
    expect(mockEmail.sendStaffInvite).toHaveBeenCalledWith({
      to: 'new@gym.com',
      fullName: 'New Staff',
      gymName: 'Iron Gym',
      gymCode: 'IRON',
      token: 'new-token',
    });
    expect(result).toEqual({ email: 'new@gym.com', emailSent: true });
  });

  it('reports a failed email without throwing', async () => {
    (mockEmail.sendStaffInvite as jest.Mock).mockResolvedValue(false);
    await expect(useCase.execute('gym-1', 'staff-1', caller)).resolves.toEqual({
      email: 'new@gym.com',
      emailSent: false,
    });
  });

  it('returns 404 for staff in another gym', async () => {
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute('gym-1', 'staff-x', caller)).rejects.toThrow(NotFoundError);
    expect(mockRepo.reissueInviteToken).not.toHaveBeenCalled();
  });

  it('refuses when the person already has a password', async () => {
    (mockRepo.userHasPassword as jest.Mock).mockResolvedValue(true);
    await expect(useCase.execute('gym-1', 'staff-1', caller)).rejects.toThrow(ConflictError);
    expect(mockRepo.reissueInviteToken).not.toHaveBeenCalled();
  });

  it('refuses for deactivated staff', async () => {
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue({ ...pendingStaff, isActive: false });
    await expect(useCase.execute('gym-1', 'staff-1', caller)).rejects.toThrow(ConflictError);
  });

  it('requires staff.manage', async () => {
    const noPermission: GymAuthUser = { ...caller, roles: ['TRAINER'], permissions: [] };
    await expect(useCase.execute('gym-1', 'staff-1', noPermission)).rejects.toThrow(ForbiddenError);
  });

  it('only an owner can resend to an owner', async () => {
    const staffCaller: GymAuthUser = { ...caller, roles: ['STAFF'] };
    (mockRepo.findStaffById as jest.Mock).mockResolvedValue({
      ...pendingStaff,
      roles: [{ id: 'r2', roleId: 'role-owner', role: { id: 'role-owner', name: 'OWNER' } }],
    });
    await expect(useCase.execute('gym-1', 'staff-1', staffCaller)).rejects.toThrow(ForbiddenError);
  });
});
