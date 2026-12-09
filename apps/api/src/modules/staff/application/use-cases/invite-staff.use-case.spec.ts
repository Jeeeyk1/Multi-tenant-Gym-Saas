import { InviteStaffUseCase } from './invite-staff.use-case';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../../common/errors';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { EmailService } from '../../../../common/email/email.service';
import type { OrgAuthUser, GymAuthUser } from '../../../../common/types/auth.types';
import { StaffRole } from '../../../../common/enums';

const mockRepo = {
  findUserByEmail: jest.fn(),
  findGymForInvite: jest.fn(),
  findStaffByUserId: jest.fn(),
  inviteStaff: jest.fn(),
} as unknown as StaffRepository;

const mockEmail = {
  sendStaffInvite: jest.fn(),
  sendStaffAdded: jest.fn(),
} as unknown as EmailService;

const gym = { name: 'Iron Gym', code: 'IRON' };

const orgCaller: OrgAuthUser = {
  sub: 'user-org',
  type: 'org',
  organizationId: 'org-1',
  orgRole: 'OWNER',
};

const gymCallerWithPermission: GymAuthUser = {
  sub: 'user-gym',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['STAFF'],
  permissions: ['staff.manage'],
};

const gymCallerWithoutPermission: GymAuthUser = {
  sub: 'user-gym-2',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['TRAINER'],
  permissions: ['checkins.manage'],
};

const validInput = { email: 'newstaff@gym.com', fullName: 'New Staff' };

describe('InviteStaffUseCase', () => {
  let useCase: InviteStaffUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockRepo.findGymForInvite as jest.Mock).mockResolvedValue(gym);
    (mockEmail.sendStaffInvite as jest.Mock).mockResolvedValue(true);
    (mockEmail.sendStaffAdded as jest.Mock).mockResolvedValue(true);
    useCase = new InviteStaffUseCase(mockRepo, mockEmail);
  });

  it('invites a brand-new user (no existing account)', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({
      staffId: 'staff-1',
      userId: 'user-new',
      inviteToken: 'tok-abc',
    });

    const result = await useCase.execute('gym-1', validInput, orgCaller);

    expect(result).toEqual({ staffId: 'staff-1', userId: 'user-new', activationRequired: true, emailSent: true });
    expect(result).not.toHaveProperty('inviteToken');
    expect(mockRepo.inviteStaff).toHaveBeenCalledWith(
      expect.objectContaining({ gymId: 'gym-1', email: validInput.email, existingUserId: undefined, issueInviteToken: true }),
    );
    expect(mockEmail.sendStaffInvite).toHaveBeenCalledWith({
      to: validInput.email,
      fullName: validInput.fullName,
      gymName: 'Iron Gym',
      gymCode: 'IRON',
      token: 'tok-abc',
    });
    expect(mockEmail.sendStaffAdded).not.toHaveBeenCalled();
  });

  it('only tells an existing user who already has a password that they were added (no activation link)', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({
      id: 'user-existing', email: validInput.email, fullName: 'Existing Name', isActive: true, hasPassword: true,
    });
    (mockRepo.findStaffByUserId as jest.Mock).mockResolvedValue(null);
    (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({ staffId: 'staff-4', userId: 'user-existing', inviteToken: null });

    const result = await useCase.execute('gym-1', validInput, orgCaller);

    expect(mockRepo.inviteStaff).toHaveBeenCalledWith(expect.objectContaining({ issueInviteToken: false }));
    expect(mockEmail.sendStaffInvite).not.toHaveBeenCalled();
    expect(mockEmail.sendStaffAdded).toHaveBeenCalledWith({
      to: validInput.email,
      fullName: 'Existing Name',
      gymName: 'Iron Gym',
      gymCode: 'IRON',
    });
    expect(result).toEqual({ staffId: 'staff-4', userId: 'user-existing', activationRequired: false, emailSent: true });
  });

  it('sends an activation link to an existing user who never set a password', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({
      id: 'user-pending', email: validInput.email, fullName: 'Pending', isActive: true, hasPassword: false,
    });
    (mockRepo.findStaffByUserId as jest.Mock).mockResolvedValue(null);
    (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({ staffId: 'staff-5', userId: 'user-pending', inviteToken: 'tok-p' });

    const result = await useCase.execute('gym-1', validInput, orgCaller);

    expect(mockRepo.inviteStaff).toHaveBeenCalledWith(expect.objectContaining({ issueInviteToken: true }));
    expect(mockEmail.sendStaffInvite).toHaveBeenCalledWith(expect.objectContaining({ token: 'tok-p' }));
    expect(result.activationRequired).toBe(true);
  });

  it('reports a failed email without failing the invite', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({ staffId: 'staff-6', userId: 'u6', inviteToken: 't6' });
    (mockEmail.sendStaffInvite as jest.Mock).mockResolvedValue(false);

    const result = await useCase.execute('gym-1', validInput, orgCaller);

    expect(result.emailSent).toBe(false);
  });

  it('throws NotFoundError when the gym does not exist', async () => {
    (mockRepo.findGymForInvite as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('gym-1', validInput, orgCaller)).rejects.toThrow(NotFoundError);
    expect(mockRepo.inviteStaff).not.toHaveBeenCalled();
  });

  it('links an existing user account instead of creating a new one', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'user-existing', email: validInput.email, fullName: 'Existing', isActive: true });
    (mockRepo.findStaffByUserId as jest.Mock).mockResolvedValue(null);
    (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({
      staffId: 'staff-2',
      userId: 'user-existing',
      inviteToken: 'tok-xyz',
    });

    const result = await useCase.execute('gym-1', validInput, orgCaller);

    expect(result.userId).toBe('user-existing');
    expect(mockRepo.inviteStaff).toHaveBeenCalledWith(
      expect.objectContaining({ existingUserId: 'user-existing' }),
    );
  });

  it('throws ConflictError when user is already staff at this gym', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'user-existing', email: validInput.email, fullName: 'Existing', isActive: true });
    (mockRepo.findStaffByUserId as jest.Mock).mockResolvedValue({ id: 'staff-existing', isActive: true });

    await expect(useCase.execute('gym-1', validInput, orgCaller)).rejects.toThrow(ConflictError);
    expect(mockRepo.inviteStaff).not.toHaveBeenCalled();
  });

  it('throws ForbiddenError when gym-level caller lacks staff.manage permission', async () => {
    await expect(
      useCase.execute('gym-1', validInput, gymCallerWithoutPermission),
    ).rejects.toThrow(ForbiddenError);
    expect(mockRepo.findUserByEmail).not.toHaveBeenCalled();
  });

  it('throws ForbiddenError when gym-level caller accesses a different gym', async () => {
    await expect(
      useCase.execute('gym-other', validInput, gymCallerWithPermission),
    ).rejects.toThrow(ForbiddenError);
  });

  it('succeeds when gym-level caller has staff.manage and targets their own gym', async () => {
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({
      staffId: 'staff-3',
      userId: 'user-new-2',
      inviteToken: 'tok-gym',
    });

    const result = await useCase.execute('gym-1', validInput, gymCallerWithPermission);

    expect(result.staffId).toBe('staff-3');
  });

  describe('with a role', () => {
    beforeEach(() => {
      (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);
      (mockRepo.inviteStaff as jest.Mock).mockResolvedValue({ staffId: 's1', userId: 'u1', inviteToken: 't' });
    });

    it('gives the role in the same call', async () => {
      await useCase.execute('gym-1', { ...validInput, role: StaffRole.TRAINER }, gymCallerWithPermission);
      expect(mockRepo.inviteStaff).toHaveBeenCalledWith(
        expect.objectContaining({ roleName: StaffRole.TRAINER, invitedBy: 'user-gym' }),
      );
    });

    it('refuses to make someone an owner unless the caller is an owner', async () => {
      await expect(
        useCase.execute('gym-1', { ...validInput, role: StaffRole.OWNER }, gymCallerWithPermission),
      ).rejects.toMatchObject({ code: 'OWNER_ROLE_PROTECTED' });
      expect(mockRepo.inviteStaff).not.toHaveBeenCalled();
    });

    it('lets an owner invite another owner', async () => {
      const owner: GymAuthUser = { ...gymCallerWithPermission, roles: [StaffRole.OWNER] };
      await useCase.execute('gym-1', { ...validInput, role: StaffRole.OWNER }, owner);
      expect(mockRepo.inviteStaff).toHaveBeenCalledWith(expect.objectContaining({ roleName: StaffRole.OWNER }));
    });
  });
});
