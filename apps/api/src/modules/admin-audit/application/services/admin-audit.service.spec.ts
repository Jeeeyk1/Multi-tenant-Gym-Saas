import { Logger } from '@nestjs/common';
import { AdminAuditService } from './admin-audit.service';
import type { AdminAuditRepository } from '../../infrastructure/persistence/admin-audit.repository';
import { requestContext } from '../../../../common/context/request-context';
import { AdminAuditAction, AdminAuditTargetType } from '../../../../common/enums';

const repo = { insert: jest.fn() } as unknown as jest.Mocked<AdminAuditRepository>;
const actor = { adminId: 'admin-1', ipSubject: '2001:db8:abcd:12::/64' };
const entry = {
  action: AdminAuditAction.GYM_STATUS_CHANGED,
  targetType: AdminAuditTargetType.GYM,
  targetId: 'gym-1',
  before: { status: 'ACTIVE' },
  after: { status: 'SUSPENDED', at: new Date('2026-12-28T00:00:00.000Z') },
};

describe('AdminAuditService', () => {
  const service = new AdminAuditService(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.insert.mockResolvedValue(undefined);
  });

  it('writes the actor, the entry and the request id, with dates as ISO strings', async () => {
    await requestContext.run('req-123', () => service.record(actor, entry));

    expect(repo.insert).toHaveBeenCalledWith(
      {
        adminId: 'admin-1',
        action: 'GYM_STATUS_CHANGED',
        targetType: 'GYM',
        targetId: 'gym-1',
        before: { status: 'ACTIVE' },
        after: { status: 'SUSPENDED', at: '2026-12-28T00:00:00.000Z' },
        ipSubject: '2001:db8:abcd:12::/64',
        requestId: 'req-123',
      },
      undefined,
    );
  });

  it('writes through the given transaction', async () => {
    const tx = { marker: 'tx' } as never;
    await service.inTransaction(actor, entry)(tx);
    expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ requestId: null }), tx);
  });

  it('propagates a failed write inside a transaction, so the change rolls back', async () => {
    repo.insert.mockRejectedValue(new Error('db down'));
    await expect(service.record(actor, entry, {} as never)).rejects.toThrow('db down');
  });

  it('logs, rather than throws, a failed write after a change that already committed', async () => {
    const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    repo.insert.mockRejectedValue(new Error('db down'));

    await expect(service.recordAfter(actor, entry)).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('action=GYM_STATUS_CHANGED target=GYM:gym-1 admin=admin-1'));
    errorSpy.mockRestore();
  });
});
