import { CreateOrganizationUseCase } from './create-organization.use-case';
import { ConflictError } from '../../../../common/errors';
import type { OrganizationRepository } from '../../infrastructure/persistence/organization.repository';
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
  findBySlug: jest.fn(),
  findById: jest.fn(),
  findUserByEmail: jest.fn(),
  createWithOwner: jest.fn(),
} as unknown as OrganizationRepository;

const mockEmail = {
  sendOrgOwnerInvite: jest.fn().mockResolvedValue(true),
} as unknown as EmailService;

const validInput = {
  name: 'Fitlife PH',
  slug: 'fitlife',
  ownerEmail: 'owner@fitlife.com',
  ownerFullName: 'Jake',
};

describe('CreateOrganizationUseCase', () => {
  let useCase: CreateOrganizationUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new CreateOrganizationUseCase(mockRepo, mockEmail, audit);
  });

  it('creates the organization and emails the invite when slug and email are both available', async () => {
    (mockRepo.findBySlug as jest.Mock).mockResolvedValue(null);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (mockRepo.createWithOwner as jest.Mock).mockResolvedValue({
      organizationId: 'org-1',
      inviteToken: 'token-abc',
    });

    const result = await useCase.execute(validInput, actor);

    expect(result).toEqual({ organizationId: 'org-1', emailSent: true });
    expect(mockRepo.createWithOwner).toHaveBeenCalledWith(validInput, expect.any(Function));
    const hook = (mockRepo.createWithOwner as jest.Mock).mock.calls[0][1];
    await hook('tx', 'org-1');
    expect(audit.record).toHaveBeenCalledWith(
      actor,
      { action: 'ORGANIZATION_CREATED', targetType: 'ORGANIZATION', targetId: 'org-1', after: { slug: validInput.slug.toLowerCase() } },
      'tx',
    );
    expect(mockEmail.sendOrgOwnerInvite).toHaveBeenCalledWith({
      to: 'owner@fitlife.com',
      fullName: 'Jake',
      organizationName: 'Fitlife PH',
      token: 'token-abc',
    });
  });

  it('throws ConflictError when slug is already taken', async () => {
    (mockRepo.findBySlug as jest.Mock).mockResolvedValue({ id: 'org-existing' });

    await expect(useCase.execute(validInput, actor)).rejects.toThrow(ConflictError);
    expect(mockRepo.findUserByEmail).not.toHaveBeenCalled();
    expect(mockRepo.createWithOwner).not.toHaveBeenCalled();
  });

  it('throws ConflictError when owner email is already taken', async () => {
    (mockRepo.findBySlug as jest.Mock).mockResolvedValue(null);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue({ id: 'user-existing' });

    await expect(useCase.execute(validInput, actor)).rejects.toThrow(ConflictError);
    expect(mockRepo.createWithOwner).not.toHaveBeenCalled();
  });

  it('reports a failed invite email without failing the request', async () => {
    (mockRepo.findBySlug as jest.Mock).mockResolvedValue(null);
    (mockRepo.findUserByEmail as jest.Mock).mockResolvedValue(null);
    (mockRepo.createWithOwner as jest.Mock).mockResolvedValue({ organizationId: 'org-1', inviteToken: 'token-abc' });
    (mockEmail.sendOrgOwnerInvite as jest.Mock).mockResolvedValueOnce(false);

    await expect(useCase.execute(validInput, actor)).resolves.toEqual({ organizationId: 'org-1', emailSent: false });
  });
});
