import * as bcrypt from 'bcrypt';
import { AcceptStaffInvitationUseCase } from './accept-staff-invitation.use-case';
import { PreviewStaffInvitationUseCase } from './preview-staff-invitation.use-case';
import { CancelStaffInvitationUseCase } from './cancel-staff-invitation.use-case';
import { ResendStaffInvitationUseCase } from './resend-staff-invitation.use-case';
import { StaffInvitationAccessService } from '../services/staff-invitation-access.service';
import { hashToken } from '../../../../common/auth/token-hash';
import { LoginType, StaffInvitationStatus, StaffRole } from '../../../../common/enums';
import type { StaffInvitationsRepository } from '../../infrastructure/persistence/staff-invitations.repository';
import type { StaffRepository } from '../../infrastructure/persistence/staff.repository';
import type { EmailService } from '../../../../common/email/email.service';
import type { GymAuthUser } from '../../../../common/types/auth.types';

jest.mock('bcrypt', () => ({ hash: jest.fn().mockResolvedValue('hashed-password') }));

const TOKEN = 'a'.repeat(64);

const repo = {
  findByTokenHash: jest.fn(),
  findAccountByEmail: jest.fn(),
  accept: jest.fn(),
  findOpenInGym: jest.fn(),
  cancel: jest.fn(),
  reissueToken: jest.fn(),
} as unknown as jest.Mocked<StaffInvitationsRepository>;
const staffRepo = { findGymForInvite: jest.fn() } as unknown as jest.Mocked<StaffRepository>;
const email = { sendStaffInvitation: jest.fn() } as unknown as jest.Mocked<EmailService>;

const pending = (overrides: Record<string, unknown> = {}) => ({
  id: 'inv-1',
  gymId: 'gym-b',
  email: 'sam@example.com',
  fullName: 'Sam Typed',
  phone: '+63 911',
  role: StaffRole.TRAINER,
  status: StaffInvitationStatus.PENDING,
  expiresAt: new Date(Date.now() + 86_400_000),
  gym: { name: 'Gym B', code: 'GYMB' },
  ...overrides,
});
const accountWithPassword = { id: 'user-sam', isActive: true, deletedAt: null, hasPassword: true };

const session = (sub: string): GymAuthUser => ({
  sub,
  type: 'gym',
  gymId: 'gym-a',
  roles: [StaffRole.STAFF],
  permissions: [],
});

const access = new StaffInvitationAccessService(repo);
const accept = new AcceptStaffInvitationUseCase(access, repo);
const preview = new PreviewStaffInvitationUseCase(access);

beforeEach(() => {
  jest.clearAllMocks();
  repo.findByTokenHash.mockResolvedValue(pending() as never);
  repo.findAccountByEmail.mockResolvedValue(accountWithPassword as never);
  repo.accept.mockResolvedValue({ outcome: 'ACCEPTED', userId: 'user-sam', staffId: 'staff-9' });
});

describe('AcceptStaffInvitationUseCase', () => {
  it('links an existing account by the token alone, without touching its password', async () => {
    const result = await accept.execute(TOKEN, 'ignored-password', undefined);

    expect(repo.findByTokenHash).toHaveBeenCalledWith(hashToken(TOKEN));
    expect(repo.accept).toHaveBeenCalledWith({
      invitationId: 'inv-1',
      tokenHash: hashToken(TOKEN),
      gymId: 'gym-b',
      email: 'sam@example.com',
      fullName: 'Sam Typed',
      phone: '+63 911',
      role: StaffRole.TRAINER,
      existingUserId: 'user-sam',
      passwordHash: undefined,
    });
    expect(bcrypt.hash).not.toHaveBeenCalled();
    expect(result).toEqual({ gymName: 'Gym B', signIn: { type: LoginType.GYM, code: 'GYMB' } });
  });

  it('accepts while signed in as the invited account', async () => {
    await expect(accept.execute(TOKEN, undefined, session('user-sam'))).resolves.toMatchObject({ gymName: 'Gym B' });
  });

  it('refuses a session for a different account, and changes nothing', async () => {
    await expect(accept.execute(TOKEN, undefined, session('user-other'))).rejects.toMatchObject({
      code: 'SIGNED_IN_AS_DIFFERENT_USER',
    });
    expect(repo.accept).not.toHaveBeenCalled();
  });

  it('refuses any session when the invited email has no account yet', async () => {
    repo.findAccountByEmail.mockResolvedValue(null);
    await expect(accept.execute(TOKEN, 'Password-123', session('user-other'))).rejects.toMatchObject({
      code: 'SIGNED_IN_AS_DIFFERENT_USER',
    });
    expect(repo.accept).not.toHaveBeenCalled();
  });

  it('creates the account with a password for a new person', async () => {
    repo.findAccountByEmail.mockResolvedValue(null);
    await accept.execute(TOKEN, 'Password-123', undefined);
    expect(repo.accept).toHaveBeenCalledWith(
      expect.objectContaining({ existingUserId: null, passwordHash: 'hashed-password' }),
    );
  });

  it('sets the first password on an account that never had one', async () => {
    repo.findAccountByEmail.mockResolvedValue({ ...accountWithPassword, hasPassword: false } as never);
    await accept.execute(TOKEN, 'Password-123', undefined);
    expect(repo.accept).toHaveBeenCalledWith(
      expect.objectContaining({ existingUserId: 'user-sam', passwordHash: 'hashed-password' }),
    );
  });

  it('asks for a password when the account needs one', async () => {
    repo.findAccountByEmail.mockResolvedValue(null);
    await expect(accept.execute(TOKEN, undefined, undefined)).rejects.toMatchObject({ code: 'PASSWORD_REQUIRED' });
    expect(repo.accept).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown token', null, 'STAFF_INVITE_INVALID'],
    ['an accepted invitation', pending({ status: StaffInvitationStatus.ACCEPTED }), 'STAFF_INVITE_USED'],
    ['a cancelled invitation', pending({ status: StaffInvitationStatus.CANCELLED }), 'STAFF_INVITE_INVALID'],
    ['a replaced invitation', pending({ status: StaffInvitationStatus.EXPIRED }), 'STAFF_INVITE_INVALID'],
    ['an expired invitation', pending({ expiresAt: new Date(Date.now() - 1000) }), 'STAFF_INVITE_EXPIRED'],
  ])('refuses %s', async (_label, row, code) => {
    repo.findByTokenHash.mockResolvedValue(row as never);
    await expect(accept.execute(TOKEN, undefined, undefined)).rejects.toMatchObject({ code });
    expect(repo.accept).not.toHaveBeenCalled();
  });

  it('refuses a disabled account', async () => {
    repo.findAccountByEmail.mockResolvedValue({ ...accountWithPassword, isActive: false } as never);
    await expect(accept.execute(TOKEN, undefined, undefined)).rejects.toMatchObject({ code: 'ACCOUNT_INACTIVE' });
  });

  it.each([
    ['NOT_CLAIMED', 'STAFF_INVITE_USED'],
    ['STAFF_INACTIVE', 'STAFF_INACTIVE'],
    ['ACCOUNT_CHANGED', 'ACCOUNT_CHANGED'],
  ] as const)('maps a %s outcome (e.g. a second, concurrent accept) to %s', async (outcome, code) => {
    repo.accept.mockResolvedValue({ outcome } as never);
    await expect(accept.execute(TOKEN, undefined, undefined)).rejects.toMatchObject({ code });
  });
});

describe('PreviewStaffInvitationUseCase', () => {
  it('shows the gym, the typed details and whether a password is needed', async () => {
    await expect(preview.execute(TOKEN, undefined)).resolves.toEqual({
      gymName: 'Gym B',
      email: 'sam@example.com',
      fullName: 'Sam Typed',
      role: StaffRole.TRAINER,
      expiresAt: expect.any(Date),
      passwordRequired: false,
    });
    repo.findAccountByEmail.mockResolvedValue(null);
    await expect(preview.execute(TOKEN, undefined)).resolves.toMatchObject({ passwordRequired: true });
  });

  it('refuses a session for a different account', async () => {
    await expect(preview.execute(TOKEN, session('user-other'))).rejects.toMatchObject({
      code: 'SIGNED_IN_AS_DIFFERENT_USER',
    });
  });
});

describe('Cancel and resend', () => {
  const owner: GymAuthUser = { ...session('user-owner'), gymId: 'gym-b', roles: [StaffRole.OWNER], permissions: ['staff.manage'] };
  const manager: GymAuthUser = { ...owner, sub: 'user-manager', roles: [StaffRole.STAFF] };
  const cancel = new CancelStaffInvitationUseCase(repo);
  const resend = new ResendStaffInvitationUseCase(staffRepo, repo, email);
  const open = { id: 'inv-1', email: 'sam@example.com', fullName: 'Sam Typed', role: StaffRole.STAFF };

  beforeEach(() => {
    repo.findOpenInGym.mockResolvedValue(open);
    repo.cancel.mockResolvedValue(true);
    repo.reissueToken.mockResolvedValue({ token: 'new-token', expiresAt: new Date('2026-12-20T00:00:00Z') });
    staffRepo.findGymForInvite.mockResolvedValue({ name: 'Gym B', code: 'GYMB' });
    email.sendStaffInvitation.mockResolvedValue(true);
  });

  it('cancels an open invitation in the caller gym', async () => {
    await cancel.execute('gym-b', 'inv-1', manager);
    expect(repo.findOpenInGym).toHaveBeenCalledWith('inv-1', 'gym-b');
    expect(repo.cancel).toHaveBeenCalledWith('inv-1', 'gym-b');
  });

  it('answers 404 for an invitation that is not open in this gym, or closed meanwhile', async () => {
    repo.findOpenInGym.mockResolvedValueOnce(null);
    await expect(cancel.execute('gym-b', 'inv-1', manager)).rejects.toMatchObject({ code: 'STAFF_INVITE_NOT_FOUND' });
    repo.cancel.mockResolvedValueOnce(false);
    await expect(cancel.execute('gym-b', 'inv-1', manager)).rejects.toMatchObject({ code: 'STAFF_INVITE_NOT_FOUND' });
  });

  it('refuses another gym and a caller without staff.manage', async () => {
    await expect(cancel.execute('gym-a', 'inv-1', manager)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    await expect(resend.execute('gym-b', 'inv-1', { ...manager, permissions: [] })).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(repo.cancel).not.toHaveBeenCalled();
    expect(repo.reissueToken).not.toHaveBeenCalled();
  });

  it('only lets an owner cancel or resend an owner invitation', async () => {
    repo.findOpenInGym.mockResolvedValue({ ...open, role: StaffRole.OWNER });
    await expect(cancel.execute('gym-b', 'inv-1', manager)).rejects.toMatchObject({ code: 'OWNER_ROLE_PROTECTED' });
    await expect(resend.execute('gym-b', 'inv-1', manager)).rejects.toMatchObject({ code: 'OWNER_ROLE_PROTECTED' });
    await cancel.execute('gym-b', 'inv-1', owner);
    expect(repo.cancel).toHaveBeenCalledTimes(1);
  });

  it('resends with a new token to the typed email and name', async () => {
    const result = await resend.execute('gym-b', 'inv-1', manager);
    expect(repo.reissueToken).toHaveBeenCalledWith('inv-1', 'gym-b');
    expect(email.sendStaffInvitation).toHaveBeenCalledWith({
      to: 'sam@example.com',
      fullName: 'Sam Typed',
      gymName: 'Gym B',
      token: 'new-token',
    });
    expect(result).toEqual({ email: 'sam@example.com', expiresAt: new Date('2026-12-20T00:00:00Z'), emailSent: true });
  });

  it('answers 404 when the invitation closed before the resend', async () => {
    repo.reissueToken.mockResolvedValue(null);
    await expect(resend.execute('gym-b', 'inv-1', manager)).rejects.toMatchObject({ code: 'STAFF_INVITE_NOT_FOUND' });
    expect(email.sendStaffInvitation).not.toHaveBeenCalled();
  });
});
