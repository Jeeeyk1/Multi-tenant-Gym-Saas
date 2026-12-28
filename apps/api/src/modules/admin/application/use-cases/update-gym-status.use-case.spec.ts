import { UpdateGymStatusUseCase } from './update-gym-status.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';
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

const repo = { findGymStatus: jest.fn(), updateGymStatus: jest.fn() } as unknown as jest.Mocked<AdminRepository>;
const sessions = { endAllGymSessions: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<SessionRevocationService>;

describe('UpdateGymStatusUseCase', () => {
  const useCase = new UpdateGymStatusUseCase(repo, sessions, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findGymStatus.mockResolvedValue({ id: 'gym-1', status: 'ACTIVE' });
    (repo.updateGymStatus as jest.Mock).mockImplementation(async (id: string, status: string) => ({ id, name: 'Gym', status }));
  });

  it("suspends the gym and ends every session issued for it", async () => {
    await expect(useCase.execute('gym-1', 'SUSPENDED', actor)).resolves.toEqual({ id: 'gym-1', name: 'Gym', status: 'SUSPENDED' });
    expect(sessions.endAllGymSessions).toHaveBeenCalledWith('gym-1', SessionEndReason.GYM_SUSPENDED);
    await runAuditHook(repo.updateGymStatus);
    expect(record).toHaveBeenCalledWith(actor, {
      action: 'GYM_STATUS_CHANGED',
      targetType: 'GYM',
      targetId: 'gym-1',
      before: { status: 'ACTIVE' },
      after: { status: 'SUSPENDED' },
    }, TX);
  });

  it('answers 404 GYM_NOT_FOUND for an unknown gym and changes nothing', async () => {
    repo.findGymStatus.mockResolvedValue(null);

    await expect(useCase.execute('missing', 'SUSPENDED', actor)).rejects.toMatchObject({ statusCode: 404, code: 'GYM_NOT_FOUND' });
    expect(repo.updateGymStatus).not.toHaveBeenCalled();
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
    expect(audit.inTransaction).not.toHaveBeenCalled();
  });

  it('fails, and ends no sessions, when the audit entry cannot be written (the repository rolls the change back)', async () => {
    (repo.updateGymStatus as jest.Mock).mockImplementationOnce(async (_id: string, _status: string, hook: (tx: unknown) => Promise<void>) => {
      await hook(TX);
      return { id: 'gym-1', name: 'Gym', status: 'SUSPENDED' };
    });
    record.mockRejectedValueOnce(new Error('insert failed'));

    await expect(useCase.execute('gym-1', 'SUSPENDED', actor)).rejects.toThrow('insert failed');
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
  });

  it('leaves sessions alone when the gym is made active again', async () => {
    await useCase.execute('gym-1', 'ACTIVE', actor);
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
  });
});
