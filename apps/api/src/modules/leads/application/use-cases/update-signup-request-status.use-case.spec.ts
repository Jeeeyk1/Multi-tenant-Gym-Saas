import { UpdateSignupRequestStatusUseCase } from './update-signup-request-status.use-case';
import type { LeadsRepository } from '../../infrastructure/persistence/leads.repository';
import { SignupRequestStatus } from '../../../../common/enums';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const audit = {
  record: jest.fn().mockResolvedValue(undefined),
  recordAfter: jest.fn().mockResolvedValue(undefined),
  inTransaction: jest.fn((_actor: unknown, entry: unknown) => Object.assign(jest.fn().mockResolvedValue(undefined), { entry })),
} as unknown as jest.Mocked<AdminAuditService>;
const actor: AdminActor = { adminId: 'admin-1', ipSubject: '203.0.113.7' };

const repo = {
  findById: jest.fn(),
  updateStatus: jest.fn(),
} as unknown as jest.Mocked<LeadsRepository>;

describe('UpdateSignupRequestStatusUseCase', () => {
  let useCase: UpdateSignupRequestStatusUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new UpdateSignupRequestStatusUseCase(repo, audit);
  });

  it('marks a NEW request CONTACTED with notes', async () => {
    repo.findById.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.NEW } as never);
    repo.updateStatus.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.CONTACTED } as never);

    await useCase.execute('lead-1', SignupRequestStatus.CONTACTED, 'Called, interested', actor);

    expect(repo.updateStatus).toHaveBeenCalledWith('lead-1', SignupRequestStatus.CONTACTED, 'Called, interested');
    expect(audit.recordAfter).toHaveBeenCalledWith(actor, {
      action: 'SIGNUP_REQUEST_STATUS_CHANGED',
      targetType: 'SIGNUP_REQUEST',
      targetId: 'lead-1',
      before: { status: SignupRequestStatus.NEW },
      after: { status: SignupRequestStatus.CONTACTED, notesChanged: true },
    });
    expect(JSON.stringify((audit.recordAfter as jest.Mock).mock.calls[0][1])).not.toContain('Called, interested');
  });

  it('throws when the request does not exist', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('missing', SignupRequestStatus.REJECTED, undefined, actor)).rejects.toMatchObject({
      code: 'SIGNUP_REQUEST_NOT_FOUND',
    });
  });

  it('refuses to change status once already converted', async () => {
    repo.findById.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.CONVERTED } as never);
    await expect(useCase.execute('lead-1', SignupRequestStatus.REJECTED, undefined, actor)).rejects.toMatchObject({
      code: 'SIGNUP_REQUEST_ALREADY_CONVERTED',
    });
    expect(repo.updateStatus).not.toHaveBeenCalled();
  });
});
