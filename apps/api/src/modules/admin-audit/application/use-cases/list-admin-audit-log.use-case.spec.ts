import { ListAdminAuditLogUseCase } from './list-admin-audit-log.use-case';
import type { AdminAuditRepository } from '../../infrastructure/persistence/admin-audit.repository';
import { AdminAuditTargetType } from '../../../../common/enums';

const repo = { list: jest.fn() } as unknown as jest.Mocked<AdminAuditRepository>;

describe('ListAdminAuditLogUseCase', () => {
  const useCase = new ListAdminAuditLogUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.list.mockResolvedValue([[{ id: 'e-1' }], 51] as never);
  });

  it('pages newest first with 50 a page by default', async () => {
    await expect(useCase.execute({})).resolves.toEqual({ entries: [{ id: 'e-1' }], total: 51, page: 1, limit: 50, pages: 2 });
    expect(repo.list).toHaveBeenCalledWith(1, 50, { targetType: undefined, targetId: undefined });
  });

  it('filters by target', async () => {
    await useCase.execute({ page: 2, limit: 10, targetType: AdminAuditTargetType.GYM, targetId: 'gym-1' });
    expect(repo.list).toHaveBeenCalledWith(2, 10, { targetType: 'GYM', targetId: 'gym-1' });
  });
});
