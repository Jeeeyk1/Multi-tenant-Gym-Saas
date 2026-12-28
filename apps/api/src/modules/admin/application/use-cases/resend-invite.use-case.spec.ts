import { ResendInviteUseCase } from './resend-invite.use-case';
import { ConflictError } from '../../../../common/errors';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { EmailService } from '../../../../common/email/email.service';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const record = jest.fn().mockResolvedValue(undefined);
/** Like the real service: the hook writes the entry (built from the change's result when it is a function). */
const audit = {
  record,
  inTransaction: jest.fn((actor: unknown, entry: unknown) => (tx: unknown, result: unknown) =>
    record(actor, typeof entry === 'function' ? entry(result) : entry, tx),
  ),
} as unknown as jest.Mocked<AdminAuditService>;
const actor: AdminActor = { adminId: 'admin-1', ipSubject: '203.0.113.7' };

const mockRepo = {
  findGymOwnerByGymId: jest.fn(),
  resendInviteForGymOwner: jest.fn(),
} as unknown as AdminRepository;

const mockEmail = {
  sendOwnerInvite: jest.fn(),
} as unknown as EmailService;

const owner = {
  id: 'user-1',
  email: 'owner@iron.com',
  fullName: 'Owner',
  emailVerifiedAt: null,
  gymName: 'Iron Gym',
  gymCode: 'IRON',
};

describe('ResendInviteUseCase', () => {
  let useCase: ResendInviteUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockRepo.findGymOwnerByGymId as jest.Mock).mockResolvedValue(owner);
    (mockRepo.resendInviteForGymOwner as jest.Mock).mockResolvedValue('new-token');
    (mockEmail.sendOwnerInvite as jest.Mock).mockResolvedValue(true);
    useCase = new ResendInviteUseCase(mockRepo, mockEmail, audit);
  });

  it('emails a new link and does not return it', async () => {
    const result = await useCase.execute('gym-1', actor);

    expect(mockEmail.sendOwnerInvite).toHaveBeenCalledWith({
      to: 'owner@iron.com',
      fullName: 'Owner',
      gymName: 'Iron Gym',
      gymCode: 'IRON',
      token: 'new-token',
    });
    expect(result).toEqual({ email: 'owner@iron.com', emailSent: true });
    expect(JSON.stringify(result)).not.toContain('new-token');
    expect(mockRepo.resendInviteForGymOwner).toHaveBeenCalledWith(owner.id, expect.any(Function));
    expect(audit.inTransaction).toHaveBeenCalledWith(actor, {
      action: 'OWNER_INVITE_RESENT',
      targetType: 'GYM',
      targetId: 'gym-1',
      after: { ownerUserId: owner.id },
    });
  });

  it('reports when the email could not be sent', async () => {
    (mockEmail.sendOwnerInvite as jest.Mock).mockResolvedValue(false);
    await expect(useCase.execute('gym-1', actor)).resolves.toEqual({ email: 'owner@iron.com', emailSent: false });
  });

  it('throws NotFoundError when the gym has no owner', async () => {
    (mockRepo.findGymOwnerByGymId as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute('gym-1', actor)).rejects.toMatchObject({ statusCode: 404, code: 'GYM_NOT_FOUND' });
  });

  it('refuses when the owner already activated', async () => {
    (mockRepo.findGymOwnerByGymId as jest.Mock).mockResolvedValue({ ...owner, emailVerifiedAt: new Date() });
    await expect(useCase.execute('gym-1', actor)).rejects.toThrow(ConflictError);
    expect(mockRepo.resendInviteForGymOwner).not.toHaveBeenCalled();
  });
});
