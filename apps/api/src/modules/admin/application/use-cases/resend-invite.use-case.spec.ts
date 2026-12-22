import { ResendInviteUseCase } from './resend-invite.use-case';
import { ConflictError } from '../../../../common/errors';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { EmailService } from '../../../../common/email/email.service';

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
    useCase = new ResendInviteUseCase(mockRepo, mockEmail);
  });

  it('emails a new link and does not return it', async () => {
    const result = await useCase.execute('gym-1');

    expect(mockEmail.sendOwnerInvite).toHaveBeenCalledWith({
      to: 'owner@iron.com',
      fullName: 'Owner',
      gymName: 'Iron Gym',
      gymCode: 'IRON',
      token: 'new-token',
    });
    expect(result).toEqual({ email: 'owner@iron.com', emailSent: true });
    expect(JSON.stringify(result)).not.toContain('new-token');
  });

  it('reports when the email could not be sent', async () => {
    (mockEmail.sendOwnerInvite as jest.Mock).mockResolvedValue(false);
    await expect(useCase.execute('gym-1')).resolves.toEqual({ email: 'owner@iron.com', emailSent: false });
  });

  it('throws NotFoundError when the gym has no owner', async () => {
    (mockRepo.findGymOwnerByGymId as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute('gym-1')).rejects.toMatchObject({ statusCode: 404, code: 'GYM_NOT_FOUND' });
  });

  it('refuses when the owner already activated', async () => {
    (mockRepo.findGymOwnerByGymId as jest.Mock).mockResolvedValue({ ...owner, emailVerifiedAt: new Date() });
    await expect(useCase.execute('gym-1')).rejects.toThrow(ConflictError);
    expect(mockRepo.resendInviteForGymOwner).not.toHaveBeenCalled();
  });
});
