import { ConvertSignupRequestUseCase } from './convert-signup-request.use-case';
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
  findGym: jest.fn(),
  markConverted: jest.fn(),
} as unknown as jest.Mocked<LeadsRepository>;

describe('ConvertSignupRequestUseCase', () => {
  let useCase: ConvertSignupRequestUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findGym.mockResolvedValue({ id: 'gym-1' } as never);
    useCase = new ConvertSignupRequestUseCase(repo, audit);
  });

  it('links the created gym and marks the request CONVERTED', async () => {
    repo.findById.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.CONTACTED } as never);
    repo.markConverted.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.CONVERTED, convertedGymId: 'gym-1' } as never);

    await useCase.execute('lead-1', 'gym-1', actor);

    expect(repo.markConverted).toHaveBeenCalledWith('lead-1', 'gym-1', expect.any(Function));
    await runAuditHook(repo.markConverted);
    expect(record).toHaveBeenCalledWith(actor, {
      action: 'SIGNUP_REQUEST_CONVERTED',
      targetType: 'SIGNUP_REQUEST',
      targetId: 'lead-1',
      before: { status: SignupRequestStatus.CONTACTED },
      after: { status: SignupRequestStatus.CONVERTED, gymId: 'gym-1' },
    }, TX);
  });

  it('throws when the request does not exist', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('missing', 'gym-1', actor)).rejects.toMatchObject({ code: 'SIGNUP_REQUEST_NOT_FOUND' });
  });

  it('answers 404 GYM_NOT_FOUND for a gym that does not exist and leaves the request open', async () => {
    repo.findById.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.CONTACTED } as never);
    repo.findGym.mockResolvedValue(null);

    await expect(useCase.execute('lead-1', 'missing', actor)).rejects.toMatchObject({ statusCode: 404, code: 'GYM_NOT_FOUND' });
    expect(repo.markConverted).not.toHaveBeenCalled();
  });

  it('is not idempotent — re-converting an already-converted request throws', async () => {
    repo.findById.mockResolvedValue({ id: 'lead-1', status: SignupRequestStatus.CONVERTED } as never);
    await expect(useCase.execute('lead-1', 'gym-2', actor)).rejects.toMatchObject({ code: 'SIGNUP_REQUEST_ALREADY_CONVERTED' });
    expect(repo.markConverted).not.toHaveBeenCalled();
  });
});
