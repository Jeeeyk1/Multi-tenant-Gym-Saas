import { InviteStaffUseCase } from './invite-staff.use-case';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../../common/errors';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import type { EmailService } from '../../../../common/email/email.service';
import type { OrgAuthUser, GymAuthUser } from '../../../../common/types/auth.types';
import { StaffInvitationStatus, StaffRole } from '../../../../common/enums';

const staffRepo = { findGymForInvite: jest.fn() } as unknown as jest.Mocked<StaffRepository>;
const invitations = {
  findStaffAtGymByEmail: jest.fn(),
  findOpenInvitation: jest.fn(),
  create: jest.fn(),
} as unknown as jest.Mocked<StaffInvitationsRepository>;
const email = { sendStaffInvitation: jest.fn() } as unknown as jest.Mocked<EmailService>;

const gym = { name: 'Iron Gym', code: 'IRON' };
const expiresAt = new Date('2026-12-18T00:00:00Z');

const orgCaller: OrgAuthUser = { sub: 'user-org', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };
const manager: GymAuthUser = {
  sub: 'user-gym',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['STAFF'],
  permissions: ['staff.manage'],
};
const trainer: GymAuthUser = { ...manager, sub: 'user-gym-2', roles: ['TRAINER'], permissions: ['checkins.manage'] };

const input = { email: '  NewStaff@Gym.com ', fullName: ' New Staff ', phone: '+63 900', role: StaffRole.STAFF };

describe('InviteStaffUseCase', () => {
  const useCase = new InviteStaffUseCase(staffRepo, invitations, email);

  beforeEach(() => {
    jest.clearAllMocks();
    staffRepo.findGymForInvite.mockResolvedValue(gym);
    invitations.findStaffAtGymByEmail.mockResolvedValue(null);
    invitations.findOpenInvitation.mockResolvedValue(null);
    invitations.create.mockResolvedValue({ id: 'inv-1', expiresAt, token: 'raw-token' });
    email.sendStaffInvitation.mockResolvedValue(true);
  });

  it('creates a pending invitation from what the inviter typed and emails the link', async () => {
    const result = await useCase.execute('gym-1', input, manager);

    expect(invitations.create).toHaveBeenCalledWith({
      gymId: 'gym-1',
      email: 'newstaff@gym.com',
      fullName: 'New Staff',
      phone: '+63 900',
      role: StaffRole.STAFF,
      invitedBy: 'user-gym',
    });
    expect(email.sendStaffInvitation).toHaveBeenCalledWith({
      to: 'newstaff@gym.com',
      fullName: 'New Staff',
      gymName: 'Iron Gym',
      token: 'raw-token',
    });
    expect(result).toEqual({ invitationId: 'inv-1', status: StaffInvitationStatus.PENDING, expiresAt, emailSent: true });
  });

  it('never looks up whether the email has a FitOps account, so the answer cannot depend on it', async () => {
    await useCase.execute('gym-1', input, manager);
    // The only lookups are about this gym's own team and invitations. The mock has no account lookup
    // (findAccountByEmail), so calling one would fail this test.
    expect(invitations.findStaffAtGymByEmail).toHaveBeenCalledWith('gym-1', 'newstaff@gym.com');
    expect(invitations.findOpenInvitation).toHaveBeenCalledWith('gym-1', 'newstaff@gym.com');
  });

  it('does not put the token in the response', async () => {
    const result = await useCase.execute('gym-1', input, orgCaller);
    expect(JSON.stringify(result)).not.toContain('raw-token');
  });

  it('reports emailSent false when the provider refuses, keeping the invitation', async () => {
    email.sendStaffInvitation.mockResolvedValue(false);
    await expect(useCase.execute('gym-1', input, manager)).resolves.toMatchObject({ invitationId: 'inv-1', emailSent: false });
  });

  it('refuses someone already on this gym team', async () => {
    invitations.findStaffAtGymByEmail.mockResolvedValue({ id: 'staff-1', isActive: true });
    await expect(useCase.execute('gym-1', input, manager)).rejects.toMatchObject({ code: 'STAFF_ALREADY_EXISTS' });
    expect(invitations.create).not.toHaveBeenCalled();
  });

  it('refuses a second invite while one is open and unexpired', async () => {
    invitations.findOpenInvitation.mockResolvedValue({ id: 'inv-0', expiresAt: new Date(Date.now() + 60_000) });
    await expect(useCase.execute('gym-1', input, manager)).rejects.toMatchObject({ code: 'STAFF_INVITE_PENDING' });
    expect(invitations.create).not.toHaveBeenCalled();
  });

  it('replaces an open invite that has run out', async () => {
    invitations.findOpenInvitation.mockResolvedValue({ id: 'inv-0', expiresAt: new Date(Date.now() - 60_000) });
    await expect(useCase.execute('gym-1', input, manager)).resolves.toMatchObject({ invitationId: 'inv-1' });
  });

  it('answers STAFF_INVITE_PENDING when a concurrent invite won the race', async () => {
    invitations.create.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', input, manager)).rejects.toThrow(ConflictError);
    expect(email.sendStaffInvitation).not.toHaveBeenCalled();
  });

  it('throws NotFoundError when the gym does not exist', async () => {
    staffRepo.findGymForInvite.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', input, orgCaller)).rejects.toThrow(NotFoundError);
  });

  it('refuses a caller without staff.manage, and another gym', async () => {
    await expect(useCase.execute('gym-1', input, trainer)).rejects.toThrow(ForbiddenError);
    await expect(useCase.execute('gym-other', input, manager)).rejects.toThrow(ForbiddenError);
    expect(invitations.create).not.toHaveBeenCalled();
  });

  it('refuses to invite an owner unless the caller is an owner', async () => {
    await expect(useCase.execute('gym-1', { ...input, role: StaffRole.OWNER }, manager)).rejects.toMatchObject({
      code: 'OWNER_ROLE_PROTECTED',
    });
    const owner: GymAuthUser = { ...manager, roles: [StaffRole.OWNER] };
    await useCase.execute('gym-1', { ...input, role: StaffRole.OWNER }, owner);
    expect(invitations.create).toHaveBeenCalledWith(expect.objectContaining({ role: StaffRole.OWNER }));
  });
});
