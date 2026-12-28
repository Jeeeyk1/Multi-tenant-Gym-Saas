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

  it('builds the entry from the change result when given a function', async () => {
    const tx = { marker: 'tx' } as never;
    const hook = service.inTransaction<{ id: string }>(actor, (created) => ({ ...entry, targetId: created.id }));
    await hook(tx, { id: 'gym-9' });
    expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ targetId: 'gym-9' }), tx);
  });

  it('stores a null IP subject as null', async () => {
    await service.record({ adminId: 'admin-1', ipSubject: null }, entry);
    expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ ipSubject: null }), undefined);
  });
});
