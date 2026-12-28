import { UpdateSignupRequestStatusUseCase } from './update-signup-request-status.use-case';
import type { LeadsRepository } from '../../infrastructure/persistence/leads.repository';
import { SignupRequestStatus } from '../../../../common/enums';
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
const TX = { tx: true };
/** Runs the audit hook the use case gave the repository method (its last argument), as its transaction would. */
const runAuditHook = async (method: unknown) => {
  const mock = method as jest.Mock;
  const args = mock.mock.calls[0];
  await args[args.length - 1](TX, await mock.mock.results[0].value);
};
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

    expect(repo.updateStatus).toHaveBeenCalledWith('lead-1', SignupRequestStatus.CONTACTED, 'Called, interested', expect.any(Function));
    await runAuditHook(repo.updateStatus);
    expect(record).toHaveBeenCalledWith(actor, {
      action: 'SIGNUP_REQUEST_STATUS_CHANGED',
      targetType: 'SIGNUP_REQUEST',
      targetId: 'lead-1',
      before: { status: SignupRequestStatus.NEW },
      after: { status: SignupRequestStatus.CONTACTED, notesChanged: true },
    }, TX);
    expect(JSON.stringify(record.mock.calls[0][1])).not.toContain('Called, interested');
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
