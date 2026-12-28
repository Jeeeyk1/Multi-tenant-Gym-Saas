import { UpdateGymStatusUseCase } from './update-gym-status.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';
import type { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const audit = {
  record: jest.fn().mockResolvedValue(undefined),
  recordAfter: jest.fn().mockResolvedValue(undefined),
  inTransaction: jest.fn((_actor: unknown, entry: unknown) => Object.assign(jest.fn().mockResolvedValue(undefined), { entry })),
} as unknown as jest.Mocked<AdminAuditService>;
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
    expect(audit.recordAfter).toHaveBeenCalledWith(actor, {
      action: 'GYM_STATUS_CHANGED',
      targetType: 'GYM',
      targetId: 'gym-1',
      before: { status: 'ACTIVE' },
      after: { status: 'SUSPENDED' },
    });
  });

  it('answers 404 GYM_NOT_FOUND for an unknown gym and changes nothing', async () => {
    repo.findGymStatus.mockResolvedValue(null);

    await expect(useCase.execute('missing', 'SUSPENDED', actor)).rejects.toMatchObject({ statusCode: 404, code: 'GYM_NOT_FOUND' });
    expect(repo.updateGymStatus).not.toHaveBeenCalled();
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
    expect(audit.recordAfter).not.toHaveBeenCalled();
  });

  it('leaves sessions alone when the gym is made active again', async () => {
    await useCase.execute('gym-1', 'ACTIVE', actor);
    expect(sessions.endAllGymSessions).not.toHaveBeenCalled();
  });
});
